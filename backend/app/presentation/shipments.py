from calendar import monthrange
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import StaleDataError

from app.infrastructure.db import Audit, DispatchDraft, Master, Membership, ShipmentEvent, StockMovement, StockReceipt, Tenant
from app.domain.billing import monthly_charges
from app.presentation.dispatch import active_confirmations, document_route_details, draft_shipments, saved_assignments
from app.domain.freight import amount, freight_preview, weight_tariff
from app.domain.routing import road_distance, vendor_match
from app.domain.shipment_units import shipment_units
from app.domain.small_lot import evaluate as evaluate_small_lot
from app.infrastructure.small_lot import load_small_lot
from app.permissions import permits
from app.presentation.warehouse import latest_confirmation, picking_preview
from app.presentation.shared_resources import lock_resources, schedule_conflict

POLICY = "DEVELOPMENT_BASELINE — PENDING_BUSINESS_APPROVAL"


class LifecycleRequest(BaseModel):
    revision: int = Field(ge=1)
    accept_alternative_lot: bool = False
    reason: str = Field(default="", max_length=500)
    vehicle_id: int | None = Field(default=None, gt=0)


def otsuka_distance(line, store, masters):
    if not line.get("district"):
        return amount(store.get("distance_km"))
    record = masters.get(("district", "", str(line["district"])[:5]))
    if not record:
        return None
    attrs = record.attributes
    if "distance_km" in attrs:
        return amount(attrs["distance_km"])
    try:
        lat, lng = float(attrs["lat"]), float(attrs["lng"])
    except (KeyError, TypeError, ValueError, OverflowError):
        return None
    if -90 <= lat <= 90 and -180 <= lng <= 180:
        return amount(road_distance(35.250492, 136.838181, lat, lng, 1.3))
    return None


def price_shipment_lines(lines, masters):
    groups = {}
    vendors = [row for row in masters.values() if row.kind == "vendor"]
    for line in lines:
        owner = line["owner"]
        tariff = masters.get(("tariff", owner, "freight"))
        attrs = tariff.attributes if tariff else {}
        store = masters.get(("store", owner, line["store_code"]))
        store_attrs = store.attributes if store else {}
        assignment = line["external"] or {}
        vendor = vendor_match(vendors, owner, line["vendor"]) if line.get("vendor") else None
        flag = str(vendor.attributes.get("charge", "")).strip() if vendor else ""
        if owner == "otsuka" and assignment.get("kind") == "vendor":
            destination = (line["store_code"], line["store_name"])
            groups.setdefault((destination, True), []).append((line, otsuka_distance(line, store_attrs, masters), flag))
            price = {"status": "policy_pending", "amount": None}
        elif line.get("vendor") and vendor is None:
            price = {"status": "missing_vendor", "amount": None}
        elif assignment.get("kind") == "vendor" and flag in {"×", "✕"}:
            price = {"status": "configured_zero", "amount": "0", "basis": "vendor_charge_flag"}
        elif assignment.get("kind") == "vendor" and flag != "○":
            price = {"status": "policy_pending", "amount": None}
        elif owner == "otsuka":
            destination = (line["store_code"], line["store_name"])
            group = (destination, assignment.get("kind") == "vendor")
            groups.setdefault(group, []).append((line, otsuka_distance(line, store_attrs, masters), None))
            price = {"status": "policy_pending", "amount": None}
        else:
            if owner == "ace":
                product = masters.get(("product", owner, line["product_code"]))
                owner_master = masters.get(("owner", "", owner))
                units, _ = shipment_units(
                    {"quantity": "1", "dimensions_raw": [], "weight": None, "kanzan": None},
                    product.attributes if product else {}, owner_master.attributes if owner_master else {},
                )
                line["product_saisu"] = units["saisu"] if product else None
            price = freight_preview(line, store_attrs, attrs)
        line["freight"] = {**price, "tariff_id": tariff.id if tariff else None,
                           "tariff_revision": tariff.revision if tariff else None}
    for lines_and_distances in groups.values():
        weights = [amount(line["weight"]) for line, _, _ in lines_and_distances]
        distances = {distance for _, distance, _ in lines_and_distances}
        flags = {flag for _, _, flag in lines_and_distances}
        first = lines_and_distances[0][0]
        tariff = masters.get(("tariff", "otsuka", "freight"))
        if flags <= {"×", "✕"}:
            for line, _, _ in lines_and_distances:
                line["freight"].update(status="configured_zero", amount="0", basis="vendor_charge_flag")
            continue
        if flags not in ({None}, {"○"}):
            continue
        if not tariff:
            price = {"status": "missing_tariff", "amount": None}
        elif any(weight is None for weight in weights) or len(distances) != 1 or None in distances:
            price = {"status": "missing_quantity", "amount": None}
        else:
            price = weight_tariff(tariff.attributes, sum(weights), distances.pop(),
                                  policy=tariff.attributes.get("weight_policy", "prototype_all_base"))
        if price["amount"] is None:
            for line, _, _ in lines_and_distances:
                line["freight"].update(price)
        else:
            first["freight"].update(price)
            for line, _, _ in lines_and_distances[1:]:
                line["freight"].update(status="grouped", amount="0", group_charged_on=first["key"])


def confirmation_snapshot(db, tenant, day, draft, accept_alternative_lot, vehicle_id=None):
    shipped = {line["key"] for event in active_confirmations(db, tenant, day) for line in event.actuals}
    assignments = saved_assignments(draft)
    lines = [line for line in draft_shipments(db, tenant, day) if line["key"] not in shipped
             and (vehicle_id is None or assignments.get(line["key"]) == vehicle_id)]
    keys = {line["key"] for line in lines}
    solver = draft.solver_result or {}
    external = {item["key"]: item for item in solver.get("external_assignments", [])
                if item["key"] in keys and item["key"] not in draft.assignments}
    if solver.get("stale") and (external or (keys & assignments.keys()) - draft.assignments.keys()):
        raise HTTPException(409, "shipment_plan_stale")
    if any(not route["feasible"] and (vehicle_id is None or route["vehicle_id"] == vehicle_id)
           for route in solver.get("routes", [])) and not solver.get("stale"):
        raise HTTPException(422, "shipment_route_violation")
    vehicles = {vehicle.id: vehicle for vehicle in db.scalars(select(Master).where(
        Master.tenant == tenant, Master.kind == "vehicle", Master.active,
    ))}
    if not lines or any((line["key"] not in external and assignments.get(line["key"]) not in vehicles)
                        for line in lines):
        raise HTTPException(422, "shipment_unassigned")
    allocations = {row["key"]: row for row in picking_preview(
        db, tenant, day, draft, external_keys=external, shipment_keys=keys)}
    if any(row["warnings"] or Decimal(row["shortage"]) > 0
           or any(Decimal(pick["quantity"]).quantize(Decimal("0.001")) != Decimal(pick["quantity"])
                  for pick in row["picks"]) for row in allocations.values()):
        raise HTTPException(422, "shipment_stock_invalid")
    if not accept_alternative_lot and any(Decimal(row["designated_lot_shortage"]) > 0 for row in allocations.values()):
        raise HTTPException(422, "shipment_lot_acknowledgement_required")
    masters = {(row.kind, row.owner_scope, row.code): row for row in db.scalars(select(Master).where(
        Master.tenant == tenant, Master.kind.in_(("store", "tariff", "product", "owner", "district", "vendor")),
        Master.active,
    ))}
    snapshot = []
    details = document_route_details(draft)
    for line in lines:
        vehicle = vehicles.get(assignments.get(line["key"]))
        assignment = external.get(line["key"])
        store = masters.get(("store", line["owner"], line["store_code"]))
        snapshot.append({
            **line, **details.get(line["key"], {}), "vehicle": vehicle.name if vehicle else None,
            "vehicle_id": vehicle.id if vehicle else None,
            "driver": vehicle.attributes.get("driver") if vehicle else None,
            "region": store.attributes.get("area") if store else None,
            "external": assignment, "allocation": allocations.get(line["key"]),
        })
    price_shipment_lines(snapshot, masters)
    return snapshot


def register_shipments(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    @app.get("/api/shipments/small-lot/{day}")
    def small_lot_preview(day: date, scope: Scope, db: DB):
        if not development or not permits(scope.role, "billing_read"):
            raise HTTPException(403, "permission_denied")
        key = day.isoformat()
        masters = load_small_lot(db, scope.tenant)
        draft = db.get(DispatchDraft, (scope.tenant, key))
        solution = draft.solver_result if draft else None
        external = {item["key"]: item for item in (solution or {}).get("external_assignments", [])}
        return [{"key": row["key"], "owner": row["owner"], "destination": row["store_name"],
                 **evaluate_small_lot({**row, "external": external.get(row["key"])}, masters)}
                for row in draft_shipments(db, scope.tenant, key)]

    @app.get("/api/shipments/billing-preview/{month}")
    def monthly_preview(month: str, scope: Scope, db: DB, include_small_lot: bool = False):
        if not permits(scope.role, "billing_read") or (include_small_lot and not development):
            raise HTTPException(403, "permission_denied")
        small_lot_masters = load_small_lot(db, scope.tenant) if include_small_lot else []
        try:
            start = date.fromisoformat(f"{month}-01")
        except ValueError as exc:
            raise HTTPException(422, "validation_error") from exc
        end = date(start.year + (start.month == 12), start.month % 12 + 1, 1) if start.year < 9999 else None
        if end is None:
            raise HTTPException(422, "validation_error")
        reversed_ids = select(ShipmentEvent.reverses_id).where(
            ShipmentEvent.tenant == scope.tenant, ShipmentEvent.kind == "undo", ShipmentEvent.reverses_id.is_not(None),
        )
        summaries = {}
        daily_in, daily_out, opening = {}, {}, {}
        for owner, day, quantity in db.execute(select(
            StockReceipt.owner, StockReceipt.received_on, func.sum(StockReceipt.quantity),
        ).where(StockReceipt.tenant == scope.tenant, StockReceipt.received_on < end.isoformat())
                .group_by(StockReceipt.owner, StockReceipt.received_on)):
            if day < start.isoformat():
                opening[owner] = opening.get(owner, Decimal(0)) + quantity
            else:
                daily_in[owner, day] = quantity
                summaries.setdefault(owner, {"priced_lines": 0, "unpriced_lines": 0, "estimated": Decimal(0)})
        for record in db.scalars(select(ShipmentEvent).where(
            ShipmentEvent.tenant == scope.tenant, ShipmentEvent.kind == "confirm",
            ShipmentEvent.day < end.isoformat(),
            ShipmentEvent.id.not_in(reversed_ids),
        )):
            for line in record.actuals:
                owner = line["owner"]
                quantity = Decimal(line["quantity"])
                if record.day < start.isoformat():
                    opening[owner] = opening.get(owner, Decimal(0)) - quantity
                    continue
                daily_out[owner, record.day] = daily_out.get((owner, record.day), Decimal(0)) + quantity
                total = summaries.setdefault(owner, {"priced_lines": 0, "unpriced_lines": 0, "estimated": Decimal(0)})
                price = (line.get("freight") or {}).get("amount")
                if include_small_lot:
                    small = evaluate_small_lot(line, small_lot_masters)
                    if small["replacement"]:
                        price = small["amount"]
                        total["small_lot_replacements"] = total.get("small_lot_replacements", 0) + 1
                total["priced_lines" if price is not None else "unpriced_lines"] += 1
                if price is not None:
                    total["estimated"] += Decimal(price)
        configs = {row.owner_scope: row.attributes for row in db.scalars(select(Master).where(
            Master.tenant == scope.tenant, Master.kind == "tariff", Master.code == "storage", Master.active,
        ))}
        for owner in configs.keys() | opening.keys():
            summaries.setdefault(owner, {"priced_lines": 0, "unpriced_lines": 0, "estimated": Decimal(0)})
        days = [date(start.year, start.month, day).isoformat() for day in range(1, monthrange(start.year, start.month)[1] + 1)]
        result = []
        for owner, total in sorted(summaries.items()):
            config = configs.get(owner, {})
            rows = [(daily_in.get((owner, day), Decimal(0)), daily_out.get((owner, day), Decimal(0))) for day in days]
            charges = monthly_charges(owner, rows, opening.get(owner, Decimal(0)), config,
                                      None if total["unpriced_lines"] else total["estimated"])
            result.append({"owner": owner, **total, "estimated": str(total["estimated"]) if total["priced_lines"] else None,
                           **{key: str(value) if value is not None else None for key, value in charges.items()}})
        return result

    @app.get("/api/shipments/actuals/{day}")
    def actuals(day: date, scope: Scope, db: DB):
        key = day.isoformat()
        confirmations = db.scalars(select(ShipmentEvent).where(
            ShipmentEvent.tenant == scope.tenant, ShipmentEvent.day == key, ShipmentEvent.kind == "confirm",
        ).order_by(ShipmentEvent.id.desc()))
        reversals = set(db.scalars(select(ShipmentEvent.reverses_id).where(
            ShipmentEvent.tenant == scope.tenant, ShipmentEvent.day == key, ShipmentEvent.kind == "undo",
        )))
        return [{"id": event.id, "actor": event.actor, "created_at": event.created_at,
                 "reversed": event.id in reversals, "lines": event.actuals} for event in confirmations]

    @app.post("/api/shipments/{day}/{operation}")
    def lifecycle(day: date, operation: Literal["confirm", "undo"], body: LifecycleRequest, scope: Scope, db: DB):
        permission = "shipment_confirm" if operation == "confirm" else "shipment_undo"
        if not development or not permits(scope.role, permission) or scope.tenant != "dev-food":
            raise HTTPException(403, "shipment_policy_pending")
        key = day.isoformat()
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        prior = db.scalar(select(ShipmentEvent).where(
            ShipmentEvent.tenant == scope.tenant, ShipmentEvent.day == key,
            ShipmentEvent.source_revision == body.revision,
        ))
        if prior and prior.kind == operation:
            entry = db.scalar(select(Audit).where(
                Audit.tenant == scope.tenant, Audit.target == key,
                Audit.operation == f"shipment_{operation}", Audit.after["event_id"].as_integer() == prior.id,
            ))
            if (entry.after.get("vehicle_id") if entry and entry.after else None) == body.vehicle_id:
                return {"event_id": prior.id, "revision": prior.source_revision + 1, "policy": POLICY}
        draft = db.get(DispatchDraft, (scope.tenant, key))
        if not draft or draft.revision != body.revision:
            raise HTTPException(409, "stale_revision")
        confirming = operation == "confirm"
        if body.vehicle_id is None and draft.confirmed == confirming:
            raise HTTPException(409, "shipment_confirmed" if confirming else "shipment_not_confirmed")
        if body.vehicle_id is not None and draft.confirmed:
            raise HTTPException(409, "shipment_confirmed")
        previous = None if confirming else latest_confirmation(db, scope.tenant, key)
        active = active_confirmations(db, scope.tenant, key) if body.vehicle_id is not None else []
        if not confirming and body.vehicle_id is not None:
            previous = next((event for event in active
                             if {line["vehicle_id"] for line in event.actuals} == {body.vehicle_id}), None)
        if not confirming and not previous:
            raise HTTPException(409, "shipment_not_confirmed")
        if confirming and body.vehicle_id is not None and any(line["vehicle_id"] == body.vehicle_id
                for event in active for line in event.actuals):
            raise HTTPException(409, "shipment_vehicle_dispatched")
        lines = confirmation_snapshot(db, scope.tenant, key, draft, body.accept_alternative_lot,
                                      body.vehicle_id) if confirming else []
        resource_lines = lines if confirming else previous.actuals
        vehicle_ids = {line["vehicle_id"] for line in resource_lines if line.get("vehicle_id")}
        driver_ids = {identity for line in resource_lines for identity in (
            line.get("driver_id"), *line.get("driver_resource_ids", [])
        ) if identity}
        if confirming:
            drivers = list(db.scalars(select(Master).where(
                Master.tenant == scope.tenant, Master.kind == "driver", Master.active,
            )))
            for line in lines:
                matches = {driver.id for driver in drivers if line.get("driver")
                           and line["driver"] in (driver.code, driver.name)}
                driver_ids.update(matches)
                if matches:
                    line["driver_resource_ids"] = sorted(matches)
                if len(matches) == 1:
                    line["driver_id"] = matches.pop()
        resources = vehicle_ids | driver_ids
        locked = lock_resources(db, resources)
        if confirming and resources and schedule_conflict(db, scope.tenant, key, {"window": None}, resources, locked):
            raise HTTPException(409, "shared_resource_conflict")
        event = ShipmentEvent(tenant=scope.tenant, day=key, source_revision=draft.revision, kind=operation,
                              actor=scope.username, reverses_id=previous.id if previous else None, actuals=lines)
        db.add(event)
        try:
            db.flush()
            if confirming:
                db.add_all(StockMovement(event_id=event.id, shipment_key=line["key"],
                                         receipt_id=pick["receipt_id"], delta=-Decimal(pick["quantity"]))
                           for line in lines if line["allocation"] for pick in line["allocation"]["picks"])
            else:
                movements = db.scalars(select(StockMovement).where(StockMovement.event_id == previous.id))
                db.add_all(StockMovement(event_id=event.id, shipment_key=movement.shipment_key,
                                         receipt_id=movement.receipt_id, delta=-movement.delta,
                                         reverses_id=movement.id) for movement in movements)
            draft.confirmed = confirming and body.vehicle_id is None
            draft.revision += 1
            db.add(Audit(tenant=scope.tenant, actor=scope.username, operation=f"shipment_{operation}", target=key,
                         before={"confirmed": not confirming and body.vehicle_id is None}, after={
                             "confirmed": draft.confirmed, "event_id": event.id, "policy": POLICY,
                             "vehicle_id": body.vehicle_id,
                             "reason": body.reason, "alternative_lot_accepted": body.accept_alternative_lot,
                         }))
            db.commit()
        except (IntegrityError, StaleDataError) as exc:
            db.rollback()
            raise HTTPException(409, "shipment_transaction_conflict") from exc
        return {"event_id": event.id, "revision": draft.revision, "policy": POLICY}
