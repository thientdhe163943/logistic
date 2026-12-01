import json
import os
import re
import subprocess
from math import isfinite
from hashlib import sha256
from pathlib import Path
from time import perf_counter

from pydantic import BaseModel, Field, ValidationError

from app.domain.address_key import address_key, municipality_from_address
from app.domain.routing import clean, road_distance, trunk_rule, vendor_match
from app.domain.shipment_units import KANZAN_SAISU
from app.domain.delivery_window import resolve_pin_attributes, synchronize_delivery_windows
from app.domain.dispatch_region import dispatch_region, prefecture


DISPATCH_CONFIG_FIELDS = ("depotLat", "depotLng", "start", "end", "speed", "road", "svcBase", "svcPer",
                          "rangeKm", "farTrunk", "nayoseMerge", "nayose", "regularFirst")


class Options(BaseModel):
    depotLat: float = Field(ge=-90, le=90)
    depotLng: float = Field(ge=-180, le=180)
    start: str = Field(pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    end: str = Field(pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    speed: float = Field(gt=0, le=150)
    road: float = Field(ge=1, le=10)
    svcBase: float = Field(ge=0, le=1440)
    svcPer: float = Field(ge=0, le=1440)
    rangeKm: float = Field(default=100, ge=0)
    farTrunk: str = "路線便"


class Destination(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    ws: int | None = Field(default=None, ge=0, le=1440)
    we: int | None = Field(default=None, ge=0, le=1440)
    minT: float | None = Field(default=None, gt=0)
    maxT: float | None = Field(default=None, gt=0)
    fixed_driver: str | None = None


class Capacity(BaseModel):
    cap_saisu: float = Field(gt=0)
    cap_kg: float = Field(gt=0)
    tons: float = Field(gt=0)
    driver: str | None = None


def resolve_capacity(vehicle, vehicle_type, type_name):
    def positive(value):
        try:
            number = float(value) if not isinstance(value, bool) else 0
        except (TypeError, ValueError, OverflowError):
            return None
        return number if isfinite(number) and number > 0 else None

    def converted(record):
        value = positive(record.get("cap_kanzan"))
        return value * float(KANZAN_SAISU) if value else None

    nominal = re.search(r"(?<![\d.])(\d+(?:\.\d+)?)\s*(?:t(?:ấn)?|トン)(?![a-z])", type_name, re.I)
    tons = positive(vehicle.get("tons")) or positive(vehicle_type.get("tons"))
    tons = tons or (positive(nominal[1]) if nominal else None)
    return Capacity(
        tons=tons, driver=vehicle.get("driver", vehicle_type.get("driver")),
        cap_saisu=converted(vehicle) or positive(vehicle.get("cap_saisu"))
        or positive(vehicle_type.get("cap_saisu")) or converted(vehicle_type),
        cap_kg=positive(vehicle.get("cap_kg")) or positive(vehicle_type.get("cap_kg")) or (tons * 1000 if tons else None),
    )


def vehicle_capacity(record, vehicle_type):
    if record.attributes.get("no_limit") is True:
        return None
    return resolve_capacity(record.attributes, vehicle_type.attributes if vehicle_type else {},
                            vehicle_type.name if vehicle_type else clean(record.attributes.get("vehicle_type")))


def effective_appointment(appointments, store_id, shipment_key):
    windows = appointments.get((store_id, shipment_key)) or appointments.get((store_id, None), [])
    if windows:
        return {"start": max(window["start"] for window in windows),
                "end": min(window["end"] for window in windows)}
    return None


def destination_context(row, masters, store):
    attributes = store.attributes if store else {}
    address = clean(row.get("address")) or clean(attributes.get("address"))
    city = clean(attributes.get("city")) or municipality_from_address(address)
    area = clean(attributes.get("area")) or prefecture(address)
    region = clean(attributes.get("region")) or dispatch_region(area, city)
    pin = masters.get(("map-pin", "", clean(attributes.get("map_pin_code"))))
    district = masters.get(("district", "", clean(attributes.get("district")) or clean(row.get("district"))))
    representative = next((record for code in (city, region, area)
                           if code and (record := masters.get(("region", "", code)))), None)
    resolved = resolve_pin_attributes(
        attributes, pin.attributes if pin else {},
        district=district.attributes if district else None,
        representative=representative.attributes if representative else None,
        provenance=True,
    )
    return resolved, address, city, area, region


def run_baseline(rows, masters, manual, *, manual_orders=None, shadow_preferences=None, strategies=(), day=None,
                 appointments=None, comparison_keys=None):
    config = masters.get(("business-config", "", "dispatch"))
    try:
        options = Options.model_validate(config.attributes if config else {})
        if options.start >= options.end:
            raise ValueError("invalid_dispatch_config")
    except ValidationError as exc:
        raise ValueError("dispatch_config_required") from exc
    regular_first = config.attributes.get("regularFirst") is True
    vehicles, drivers = [], {}
    for record in masters.values():
        if record.kind != "vehicle":
            continue
        type_code = record.attributes.get("vehicle_type")
        vehicle_type = masters.get(("vehicle-type", "", type_code)) if isinstance(type_code, str) else None
        type_name = vehicle_type.name if vehicle_type else clean(type_code)
        unlimited = record.attributes.get("no_limit") is True
        try:
            data = vehicle_capacity(record, vehicle_type)
        except ValidationError:
            continue
        vehicle_id = str(record.id)
        unavailable = record.attributes.get("unavailable_dates")
        available = record.attributes.get("available") is not False and not (
            isinstance(unavailable, list) and day in unavailable
        )
        category = record.attributes.get("fleet_category")
        trunk_vehicle = re.search(r"幹線|路線|tuyến trục|vận chuyển tuyến", type_name, re.IGNORECASE)
        automatic = not unlimited and available and record.attributes.get("use") is not False and (
            not trunk_vehicle or (regular_first and category == "LINKER")
        )
        vehicles.append({"id": vehicle_id, "cap": data.cap_saisu if data else None,
                         "tons": {"tons": data.tons, "kg": data.cap_kg} if data else None,
                         "automatic": automatic})
        if shadow_preferences is not None or regular_first:
            vehicles[-1].update(category=category if category in ("REGULAR", "SPOT", "LINKER") else "UNCLASSIFIED",
                                available=available and automatic)
        driver = data.driver if data else clean(record.attributes.get("driver"))
        if driver:
            drivers.setdefault(driver, []).append(vehicle_id)
    vehicle_ids = {vehicle["id"] for vehicle in vehicles}
    manual_orders = manual_orders or {}
    ordered_assignments = {key: int(vehicle) for vehicle, keys in manual_orders.items() for key in keys}
    manual = {**ordered_assignments, **manual}
    stops, pinned, free, warnings, unresolved, external = [], {}, [], [], [], []
    trunk_rules = sorted((r for r in masters.values() if r.kind == "trunk-rule"), key=lambda r: r.id)
    vendors = [r for r in masters.values() if r.kind == "vendor"]
    for row in rows:
        key = row["key"]
        if key in manual and manual[key] is None:
            unresolved.append(key)
            continue
        store = masters.get(("store", row["owner"], row["store_code"]))
        attributes, raw_address, city, area, region = destination_context(row, masters, store)
        target = str(manual[key]) if key in manual else None
        kind = "manual" if target else "automatic"
        fixed_driver = clean(attributes.get("fixed_driver"))
        if not target and fixed_driver:
            matches = drivers.get(fixed_driver, [])
            if len(matches) != 1:
                warnings.append({"key": key, "code": "fixed_vehicle_unavailable"})
                unresolved.append(key)
                continue
            target, kind = matches[0], "fixed"
        if not target:
            owner = masters.get(("owner", "", row["owner"]))
            name_only = clean(owner.attributes.get("trunkByVendor")).lower() in ("○", "◯", "ｏ", "o", "1") if owner else False
            trunk = trunk_rule(trunk_rules, row["owner"], [row["store_name"], store.name if store else ""],
                               area, city, name_only)
            if trunk and trunk != "自社便":
                external.append({"key": key, "kind": "trunk", "target": trunk})
                continue
            if row.get("vendor"):
                vendor = vendor_match(vendors, row["owner"], row["vendor"])
                if not vendor:
                    warnings.append({"key": key, "code": "vendor_routing_pending"})
                    unresolved.append(key)
                    continue
                if assignment := clean(vendor.attributes.get("assign")):
                    external.append({"key": key, "kind": "vendor", "target": assignment,
                                     "charge": clean(vendor.attributes.get("charge")) == "○"})
                    continue
        try:
            destination = Destination.model_validate(attributes)
            if destination.ws is not None and destination.we is not None and destination.ws > destination.we:
                raise ValueError
            if destination.minT is not None and destination.maxT is not None and destination.minT > destination.maxT:
                raise ValueError
            if not target and not name_only and options.rangeKm and options.farTrunk:
                distance = road_distance(options.depotLat, options.depotLng, destination.lat, destination.lng, options.road)
                if distance > options.rangeKm:
                    external.append({"key": key, "kind": "long_distance", "target": options.farTrunk,
                                     "distance_km": distance})
                    continue
            saisu, weight = float(row["saisu"]), float(row["weight"])
            if not 0 < saisu <= 1e12 or not 0 <= weight <= 1e12:
                raise ValueError
        except (ValueError, TypeError):
            warnings.append({"key": key, "code": "missing_route_inputs"})
            if key not in manual:
                unresolved.append(key)
            continue
        appointment_conflict = False
        if store and appointments and (window := effective_appointment(appointments, store.id, key)):
            start, end = window["start"], window["end"]
            if start > end:
                appointment_conflict = True
                warnings.append({"key": key, "code": "appointment_window_conflict"})
                if not target:
                    unresolved.append(key)
                    continue
            destination = destination.model_copy(update={"ws": start, "we": end})
        if target and target not in vehicle_ids:
            warnings.append({"key": key, "code": "manual_vehicle_ineligible"})
            continue
        normalized_address = address_key(raw_address, city, full_number=True)
        exceptions = config.attributes.get("nayose", {}) if config else {}
        policy = (exceptions.get(normalized_address, exceptions.get(address_key(raw_address, city), {}))
                  if normalized_address and isinstance(exceptions, dict) else {})
        group = None
        if isinstance(policy, dict):
            if policy.get("off"):
                group = (row["owner"], row["store_code"])
            elif policy.get("split"):
                company = clean(attributes.get("delivery_company"))
                group = (company,) if company else (row["owner"], row["store_code"])
        index = len(stops)
        separate_delivery = appointment_conflict or (isinstance(policy, dict) and bool(policy.get("off")))
        site = (prefecture(raw_address) or area, normalized_address)
        stops.append({"key": key, "kind": kind, "sai": saisu, "weight": weight,
                      "address_key": site if normalized_address else "", "address_group": group,
                      "separate_delivery": separate_delivery,
                      **({"physical_group": (site, group)}
                         if normalized_address and not separate_delivery else {}),
                      "coordinate_source": attributes.get("coordinate_source"),
                      "owner": row["owner"], "store_code": row["store_code"], **destination.model_dump()})
        if shadow_preferences is not None:
            stops[-1]["region"] = region
        if target:
            pinned.setdefault(target, []).append(index)
        else:
            free.append(index)
    if len(stops) > 1000 or len(vehicles) > 100:
        raise ValueError("solver_input_limit")
    conflicts = synchronize_delivery_windows(stops)
    if conflicts:
        free = [index for index in free if index not in conflicts]
        warnings.extend({"key": stops[index]["key"], "code": "delivery_window_conflict"} for index in sorted(conflicts))
    if free and not vehicles:
        raise ValueError("eligible_vehicles_required")
    source = os.getenv("LOGISTICS_SOLVER_SOURCE") or str(Path(__file__).resolve().parents[2] / "prototype" / "solver.js")
    started = perf_counter()
    snapshot = {"options": options.model_dump(), "stops": stops, "vehicles": vehicles, "pinned": pinned, "free": free}
    snapshot["merge_physical_stops"] = bool(config and str(config.attributes.get("nayoseMerge", "")).strip().lower()
                                            in ("\u25cb", "1", "true", "\u307e\u3068\u3081\u308b"))
    snapshot["regular_first"] = regular_first
    if manual_orders:
        snapshot["manual_orders"] = manual_orders
    if comparison_keys:
        snapshot["comparison_keys"] = comparison_keys
    payload = {**snapshot, "preferences": shadow_preferences, "strategies": strategies} if shadow_preferences is not None else snapshot
    outcome = subprocess.run(
        [os.getenv("LOGISTICS_NODE", "node"), str(Path(__file__).with_name("solver_bridge.cjs")), source],
        input=json.dumps(payload),
        capture_output=True, text=True, check=True, timeout=8,
    )
    result = json.loads(outcome.stdout)
    result["operation_config"] = options.model_dump(include={"start", "end", "speed", "svcBase", "svcPer"})
    result["dispatch_configuration"] = {field: config.attributes.get(field) for field in DISPATCH_CONFIG_FIELDS}
    result["elapsed_ms"] = round((perf_counter() - started) * 1000)
    result["warnings"] = [*warnings, *result.get("warnings", [])]
    result["external_assignments"] = external
    result["unassigned"] = list(dict.fromkeys([*result["unassigned"], *unresolved,
                                               *(stops[i]["key"] for i in sorted(conflicts) if stops[i]["kind"] == "automatic")]))
    result["depot"] = {"lat": options.depotLat, "lng": options.depotLng}
    result["points"] = [{"key": stop["key"], "lat": stop["lat"], "lng": stop["lng"]} for stop in stops]
    if shadow_preferences is not None:
        encoded = json.dumps([snapshot, external, unresolved, warnings, manual], sort_keys=True).encode()
        result["input_hash"] = sha256(encoded).hexdigest()
        result["solver_hash"] = sha256(Path(source).read_bytes()).hexdigest()
    return result
