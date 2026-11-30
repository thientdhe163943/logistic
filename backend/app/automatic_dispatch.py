import json
import os
import re
import subprocess
from hashlib import sha256
from pathlib import Path
from time import perf_counter

from pydantic import BaseModel, Field, ValidationError

from app.domain.address_key import municipality_from_address
from app.domain.routing import clean, road_distance, trunk_rule, vendor_match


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


def run_baseline(rows, masters, manual, *, manual_orders=None, shadow_preferences=None, strategies=(), day=None):
    config = masters.get(("business-config", "", "dispatch"))
    try:
        options = Options.model_validate(config.attributes if config else {})
        if options.start >= options.end:
            raise ValueError("invalid_dispatch_config")
    except ValidationError as exc:
        raise ValueError("dispatch_config_required") from exc
    vehicles, drivers = [], {}
    for record in masters.values():
        if record.kind != "vehicle":
            continue
        type_code = record.attributes.get("vehicle_type")
        vehicle_type = masters.get(("vehicle-type", "", type_code)) if isinstance(type_code, str) else None
        try:
            data = Capacity.model_validate({**(vehicle_type.attributes if vehicle_type else {}), **record.attributes})
        except ValidationError:
            continue
        vehicle_id = str(record.id)
        vehicles.append({"id": vehicle_id, "cap": data.cap_saisu, "tons": {"tons": data.tons, "kg": data.cap_kg}})
        if shadow_preferences is not None:
            category = record.attributes.get("fleet_category")
            unavailable = record.attributes.get("unavailable_dates")
            vehicles[-1].update(category=category if category in ("REGULAR", "SPOT", "LINKER") else "UNCLASSIFIED",
                                available=record.attributes.get("available") is not False
                                and not (isinstance(unavailable, list) and day in unavailable))
        if data.driver:
            drivers.setdefault(data.driver, []).append(vehicle_id)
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
        attributes = store.attributes if store else {}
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
            address = clean(row.get("address"))
            prefecture = re.match(r"^(北海道|東京都|大阪府|京都府|.{2,3}?県)", address)
            area = clean(attributes.get("area")) or (re.sub(r"[都府県]$", "", prefecture[1]) if prefecture else "")
            city = clean(attributes.get("city")) or municipality_from_address(address)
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
        if target and target not in vehicle_ids:
            warnings.append({"key": key, "code": "manual_vehicle_ineligible"})
            continue
        # Exact owner/store lines remain independent while physical-stop policy C05 is pending.
        index = len(stops)
        stops.append({"key": key, "kind": kind, "sai": saisu, "weight": weight,
                      "owner": row["owner"], "store_code": row["store_code"], **destination.model_dump()})
        if shadow_preferences is not None:
            stops[-1]["region"] = clean(attributes.get("region"))
        if target:
            pinned.setdefault(target, []).append(index)
        else:
            free.append(index)
    if len(stops) > 1000 or len(vehicles) > 100:
        raise ValueError("solver_input_limit")
    if free and not vehicles:
        raise ValueError("eligible_vehicles_required")
    source = os.getenv("LOGISTICS_SOLVER_SOURCE") or str(Path(__file__).resolve().parents[2] / "prototype" / "solver.js")
    started = perf_counter()
    snapshot = {"options": options.model_dump(), "stops": stops, "vehicles": vehicles, "pinned": pinned, "free": free}
    if manual_orders:
        snapshot["manual_orders"] = manual_orders
    payload = {**snapshot, "preferences": shadow_preferences, "strategies": strategies} if shadow_preferences is not None else snapshot
    outcome = subprocess.run(
        [os.getenv("LOGISTICS_NODE", "node"), str(Path(__file__).with_name("solver_bridge.cjs")), source],
        input=json.dumps(payload),
        capture_output=True, text=True, check=True, timeout=8,
    )
    result = json.loads(outcome.stdout)
    result["elapsed_ms"] = round((perf_counter() - started) * 1000)
    result["warnings"] = warnings
    result["external_assignments"] = external
    result["unassigned"].extend(unresolved)
    result["depot"] = {"lat": options.depotLat, "lng": options.depotLng}
    result["points"] = [{"key": stop["key"], "lat": stop["lat"], "lng": stop["lng"]} for stop in stops]
    if shadow_preferences is not None:
        encoded = json.dumps([snapshot, external, unresolved, warnings, manual], sort_keys=True).encode()
        result["input_hash"] = sha256(encoded).hexdigest()
        result["solver_hash"] = sha256(Path(source).read_bytes()).hexdigest()
    return result
