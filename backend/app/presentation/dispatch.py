from datetime import date
from hashlib import sha256
import json
from subprocess import SubprocessError
from typing import Annotated, Literal

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import StaleDataError

from app.permissions import permits
from app.infrastructure.db import Audit, DispatchDraft, ImportBatch, Master, Membership, OperationsEntry, ShipmentEvent, Tenant, timestamp
from app.automatic_dispatch import Options, destination_context, effective_appointment, run_baseline, vehicle_capacity
from app.domain.delivery_window import resolve_pin_attributes
from app.domain.routing import road_distance
from app.presentation.learning import approved_sequences


class DraftMove(BaseModel):
    shipment_id: str = Field(pattern=r"^[0-9]+:[0-9]+$", max_length=48)
    vehicle_id: int | None = Field(default=None, ge=1)
    revision: int = Field(ge=0)


class DraftOrder(BaseModel):
    revision: int = Field(ge=1)
    vehicle_id: int = Field(ge=1)
    shipment_ids: Annotated[list[Annotated[str, Field(pattern=r"^[0-9]+:[0-9]+$", max_length=48)]],
                            Field(max_length=1000)]


class SolveRequest(BaseModel):
    revision: int = Field(ge=0)
    include_manually_unassigned: bool = False


class PairComparisonRequest(SolveRequest):
    comparison_keys: tuple[
        Annotated[str, Field(pattern=r"^[0-9]+:[0-9]+$", max_length=48)],
        Annotated[str, Field(pattern=r"^[0-9]+:[0-9]+$", max_length=48)],
    ] | None = None


class ShadowRequest(SolveRequest):
    strategies: list[Literal["REGULAR_FIRST", "HOME_BOUND", "REGIONAL_OPTIMIZATION", "COMBINED_ADVANCED"]] = Field(
        default_factory=list, max_length=4,
    )


def draft_shipments(db, tenant, day):
    batches = db.scalars(select(ImportBatch).where(ImportBatch.tenant == tenant).order_by(ImportBatch.id))
    return [
        {"key": f"{batch.id}:{row['row']}", "owner": batch.owner,
         "store_name": row["store_name"] or row["store_code"], "quantity": row["quantity"],
         "weight": row.get("computed_weight", row["weight"]), "store_code": row["store_code"],
         "saisu": row.get("saisu"), "kanzan": row.get("computed_kanzan"), "vendor": row.get("vendor"),
         "product_code": row["product_code"], "lot": row.get("lot") or "", "address": row.get("address"),
         "district": row.get("district")}
        for batch in batches for row in batch.rows if row["date"] == day
    ]


def dispatch_vehicles(db, tenant, vehicles):
    fleet = list(vehicles)
    types = {item.code: item for item in db.scalars(select(Master).where(
        Master.tenant == tenant, Master.kind == "vehicle-type", Master.active,
    ))}
    result = []
    for vehicle in fleet:
        code = vehicle.attributes.get("vehicle_type")
        try:
            capacity = vehicle_capacity(vehicle, types.get(code) if isinstance(code, str) else None)
        except ValidationError:
            capacity = None
        result.append({"id": vehicle.id, "name": vehicle.name,
                       "capacity": capacity.model_dump(exclude={"driver"}) if capacity else None,
                       "no_limit": vehicle.attributes.get("no_limit") is True})
    return result


def appointment_windows(db, tenant, day):
    windows = {}
    for booking in db.scalars(select(OperationsEntry).where(
        OperationsEntry.tenant == tenant, OperationsEntry.day == day, OperationsEntry.kind == "bookings",
    )):
        data = booking.data
        if data.get("status") == "reserved" and (window := data.get("window")):
            target = (data["destination_id"], data.get("shipment_key"))
            windows.setdefault(target, []).append(window)
    return windows


def saved_assignments(draft):
    if not draft:
        return {}
    assignments = {
        stop["key"]: route["vehicle_id"]
        for route in (draft.solver_result or {}).get("routes", [])
        for stop in route["stops"] if route["feasible"] or stop.get("kind") == "fixed"
    }
    assignments.update({key: int(vehicle) for vehicle, keys in draft.manual_orders.items() for key in keys})
    assignments.update(draft.assignments)
    return {key: vehicle for key, vehicle in assignments.items() if vehicle is not None}


def active_confirmations(db, tenant, day):
    reverted = select(ShipmentEvent.reverses_id).where(
        ShipmentEvent.tenant == tenant, ShipmentEvent.day == day, ShipmentEvent.reverses_id.is_not(None),
    )
    return list(db.scalars(select(ShipmentEvent).where(
        ShipmentEvent.tenant == tenant, ShipmentEvent.day == day, ShipmentEvent.kind == "confirm",
        ShipmentEvent.id.not_in(reverted),
    ).order_by(ShipmentEvent.id)))


def document_route_details(draft):
    if not draft:
        return {}
    solution = draft.solver_result or {}
    routes = {} if solution.get("stale") else {
        str(route["vehicle_id"]): route["stops"] for route in solution.get("routes", []) if route["feasible"]
    }
    assignments = saved_assignments(draft)
    details = {}
    for vehicle in routes.keys() | draft.manual_orders.keys():
        stops = routes.get(vehicle, [])
        stop_keys = [stop["key"] for stop in stops]
        manual_keys = draft.manual_orders.get(vehicle, [])
        manual_set = set(manual_keys)
        ordered_manual = iter(manual_keys)
        if manual_set <= set(stop_keys):
            order = [next(ordered_manual) if key in manual_set else key for key in stop_keys]
        else:
            order = manual_keys + [key for key in stop_keys if key not in manual_set]
        if manual_keys:
            order_set = set(order)
            order.extend(key for key, assigned in assignments.items() if str(assigned) == vehicle and key not in order_set)
        for index, key in enumerate(order, 1):
            entry = {"sequence": index}
            if order == stop_keys:
                minute = round(stops[index - 1]["arrival_minute"])
                entry["arrival"] = f"{minute // 60:02d}:{minute % 60:02d}"
            details[key] = entry
    return details


def register_dispatch(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    @app.post("/api/dispatch/{day}/shadow")
    def shadow(day: date, body: ShadowRequest, scope: Scope, db: DB):
        if not development or not permits(scope.role, "dispatch_plan") or scope.tenant != "dev-food":
            raise HTTPException(403, "dispatch_policy_pending")
        key = day.isoformat()
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        draft = db.get(DispatchDraft, (scope.tenant, key))
        if not draft or draft.revision != body.revision:
            raise HTTPException(409, "stale_revision")
        if draft.confirmed:
            raise HTTPException(409, "shipment_confirmed")
        rows = draft_shipments(db, scope.tenant, key)
        if not rows:
            raise HTTPException(422, "dispatch_shipments_required")
        records = db.scalars(select(Master).where(Master.tenant == scope.tenant, Master.active).order_by(Master.id))
        masters = {(record.kind, record.owner_scope, record.code): record for record in records}
        preferences = approved_sequences(db, scope.tenant)
        try:
            result = run_baseline(rows, masters, draft.assignments, manual_orders=draft.manual_orders, shadow_preferences=preferences,
                                  strategies=body.strategies, day=key, appointments=appointment_windows(db, scope.tenant, key))
        except (OSError, SubprocessError) as exc:
            raise HTTPException(503, "solver_unavailable") from exc
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

        def summary(routes):
            return {"vehicles": len(routes), "distance_km": sum(route["distance_km"] for route in routes),
                    "infeasible_routes": sum(not route["feasible"] for route in routes),
                    "unassigned": len(result["unassigned"])}

        def sequence(route):
            return [stop["key"] for stop in route["stops"]]

        def fleet(routes):
            used = {route["vehicle_id"]: route for route in routes}
            groups = {category: {"available": 0, "used": 0, "remaining_saisu": 0, "remaining_kg": 0,
                                 "capacity_saisu": 0, "capacity_kg": 0}
                      for category in ("REGULAR", "SPOT", "LINKER", "UNCLASSIFIED")}
            for vehicle in result["fleet"]:
                group = groups[vehicle["category"]]
                route = used.get(int(vehicle["id"]))
                group["available"] += vehicle["available"]
                group["used"] += route is not None
                if vehicle["available"]:
                    group["capacity_saisu"] += vehicle["cap"]
                    group["capacity_kg"] += vehicle["tons"]["kg"]
                    group["remaining_saisu"] += max(0, vehicle["cap"] - (route["saisu"] if route else 0))
                    group["remaining_kg"] += max(0, vehicle["tons"]["kg"] - (route["weight"] if route else 0))
            return groups

        def compare(candidate):
            before = {route["vehicle_id"]: sequence(route) for route in result["routes"]}
            after = {route["vehicle_id"]: sequence(route) for route in candidate["routes"]}
            original_assignment = {stop: vehicle for vehicle, stops in before.items() for stop in stops}
            new_assignment = {stop: vehicle for vehicle, stops in after.items() for stop in stops}
            return {"metrics": summary(candidate["routes"]), "fleet": fleet(candidate["routes"]),
                    "decisions": candidate["decisions"], "learning_trace": candidate["learning_trace"],
                    "cost_status": "missing_cost_configuration",
                    "assignment_changes": [
                        {"key": key, "before_vehicle_id": original_assignment.get(key),
                         "after_vehicle_id": new_assignment.get(key)}
                        for key in sorted(original_assignment.keys() | new_assignment.keys())
                        if original_assignment.get(key) != new_assignment.get(key)
                    ],
                    "route_changes": [{"vehicle_id": vehicle, "before": before.get(vehicle, []),
                                       "after": after.get(vehicle, [])}
                                      for vehicle in sorted(before.keys() | after.keys())
                                      if before.get(vehicle) != after.get(vehicle)]}

        assisted = result["assisted_routes"]
        names = {row["key"]: row["store_name"] for row in rows}
        return {"day": key, "revision": draft.revision, "input_hash": result["input_hash"],
                "solver_hash": result["solver_hash"], "policy": "shadow-sequence-v2", "evaluated_at": timestamp(),
                "preference_hash": sha256(json.dumps(preferences, sort_keys=True).encode()).hexdigest(),
                "elapsed_ms": result["elapsed_ms"], "baseline": summary(result["routes"]), "assisted": summary(assisted),
                "route_changes": [
                    {"vehicle_id": before["vehicle_id"], "before": sequence(before), "after": sequence(after)}
                    for before, after in zip(result["routes"], assisted) if sequence(before) != sequence(after)
                ],
                "labels": names, "trace": result["trace"], "preferences": preferences,
                "warnings": result["warnings"], "unassigned_keys": result["unassigned"],
                "fleet": fleet(result["routes"]), "advanced_policy": "development-no-extra-distance-v1",
                "strategy_timing_ms": result["timing_ms"],
                "advanced": {strategy: compare(candidate) for strategy, candidate in result["advanced"].items()}}

    @app.get("/api/dispatch/{day}")
    def read_draft(day: date, scope: Scope, db: DB):
        key = day.isoformat()
        draft = db.get(DispatchDraft, (scope.tenant, key))
        vehicles = db.scalars(select(Master).where(
            Master.tenant == scope.tenant, Master.kind == "vehicle", Master.active,
        ).order_by(Master.code))
        shipped = {line["key"]: line["vehicle_id"] for event in active_confirmations(db, scope.tenant, key)
                   for line in event.actuals}
        result = draft.solver_result if draft else None
        operation_config = (result or {}).get("dispatch_configuration") or (result or {}).get("operation_config")
        operation_config_changed = False
        dispatch_config = db.scalar(select(Master).where(
            Master.tenant == scope.tenant, Master.kind == "business-config",
            Master.owner_scope == "", Master.code == "dispatch", Master.active,
        ))
        if operation_config:
            operation_config_changed = dispatch_config is None or any(
                dispatch_config.attributes.get(name) != value for name, value in operation_config.items()
            )
        shipments = draft_shipments(db, scope.tenant, key)
        assignments = saved_assignments(draft)
        appointments = appointment_windows(db, scope.tenant, key)
        if shipments:
            stores = {(record.owner_scope, record.code): record for record in db.scalars(select(Master).where(
                Master.tenant == scope.tenant, Master.active, Master.kind == "store",
                Master.owner_scope.in_({row["owner"] for row in shipments}),
                Master.code.in_({row["store_code"] for row in shipments}),
            ))}
            locations = {(record.kind, record.owner_scope, record.code): record for record in db.scalars(
                select(Master).where(Master.tenant == scope.tenant, Master.active, Master.owner_scope == "",
                                     Master.kind.in_(("map-pin", "district", "region")))
            )}
            try:
                options = Options.model_validate(dispatch_config.attributes) if dispatch_config else None
            except ValidationError:
                options = None
            for row in shipments:
                store = stores.get((row["owner"], row["store_code"]))
                attributes, _, _, _, row["region"] = destination_context(row, locations, store)
                if store and (window := effective_appointment(appointments, store.id, row["key"])):
                    row["appointment_window"] = window
                if attributes.get("ws") is not None or attributes.get("we") is not None:
                    row["map_window"] = {"start": attributes.get("ws"), "end": attributes.get("we")}
                if options and "lat" in attributes:
                    row["depot_distance_km"] = road_distance(options.depotLat, options.depotLng,
                                                            attributes["lat"], attributes["lng"], options.road)
        route_evaluation = None
        if development and dispatch_config and draft and not draft.confirmed:
            rows = [row for row in shipments if row["key"] in assignments and row["key"] not in shipped]
            if rows:
                records = db.scalars(select(Master).where(Master.tenant == scope.tenant, Master.active))
                masters = {(record.kind, record.owner_scope, record.code): record for record in records}
                try:
                    route_evaluation = run_baseline(rows, masters, assignments, manual_orders=draft.manual_orders,
                                                    day=key, appointments=appointments)
                    route_evaluation.pop("elapsed_ms", None)
                except (OSError, SubprocessError, ValueError):
                    route_evaluation = None
        return {
            "revision": draft.revision if draft else 0,
            "confirmed": bool(draft and draft.confirmed),
            "can_manage_shipment": development and scope.role == "admin" and scope.tenant == "dev-food",
            "can_create_vehicle": scope.role == "admin",
            "can_edit_appointments": development and permits(scope.role, "operations_write") and not (draft and draft.confirmed),
            "can_confirm_shipment": development and permits(scope.role, "shipment_confirm") and scope.tenant == "dev-food",
            "can_read_picking": development and permits(scope.role, "picking_read") and scope.tenant == "dev-food",
            "assignments": {**assignments, **{k: v for k, v in shipped.items() if v}},
            "manual_orders": draft.manual_orders if draft else {},
            "shipped_keys": list(shipped),
            "shipped_vehicle_ids": sorted({v for v in shipped.values() if v}),
            "solver_result": result,
            "route_evaluation": route_evaluation,
            "operation_config_changed": operation_config_changed,
            "external_assignments": [
                assignment for assignment in ((draft.solver_result or {}).get("external_assignments", []) if draft else [])
                if assignment["key"] not in draft.assignments
            ],
            "shipments": shipments,
            "vehicles": dispatch_vehicles(db, scope.tenant, vehicles),
            "top_vehicles": dispatch_config.attributes.get("topVehicles") if dispatch_config else None,
            "can_edit": development and permits(scope.role, "dispatch_plan") and scope.tenant == "dev-food" and not (draft and draft.confirmed),
        }

    @app.post("/api/dispatch/{day}/solve")
    def solve_draft(day: date, body: PairComparisonRequest, scope: Scope, db: DB, save: bool = False):
        if not development or not permits(scope.role, "dispatch_plan") or scope.tenant != "dev-food":
            raise HTTPException(403, "dispatch_policy_pending")
        if save:
            db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        key = day.isoformat()
        draft = db.get(DispatchDraft, (scope.tenant, key))
        if draft and draft.confirmed:
            raise HTTPException(409, "shipment_confirmed")
        if body.comparison_keys and (save or body.comparison_keys[0] == body.comparison_keys[1]):
            raise HTTPException(422, "dispatch_comparison_invalid")
        if body.revision != (draft.revision if draft else 0):
            raise HTTPException(409, "stale_revision")
        shipped = {line["key"]: line["vehicle_id"] for event in active_confirmations(db, scope.tenant, key)
                   for line in event.actuals}
        closed_vehicles = set(shipped.values()) - {None}
        rows = [row for row in draft_shipments(db, scope.tenant, key) if row["key"] not in shipped]
        records = db.scalars(select(Master).where(Master.tenant == scope.tenant, Master.active))
        masters = {(record.kind, record.owner_scope, record.code): record for record in records
                   if record.kind != "vehicle" or record.id not in closed_vehicles}
        if not rows:
            raise HTTPException(422, "dispatch_shipments_required")
        try:
            manual = draft.assignments if draft else {}
            if body.include_manually_unassigned:
                manual = {key: vehicle for key, vehicle in manual.items() if vehicle is not None}
            result = run_baseline(rows, masters, manual, manual_orders=draft.manual_orders if draft else {},
                                  day=key, appointments=appointment_windows(db, scope.tenant, key),
                                  comparison_keys=body.comparison_keys)
        except (OSError, SubprocessError) as exc:
            raise HTTPException(503, "solver_unavailable") from exc
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        if not save:
            return result
        if not draft:
            draft = DispatchDraft(tenant=scope.tenant, day=key, assignments={})
            db.add(draft)
        draft.solver_result = result
        if body.include_manually_unassigned:
            draft.assignments = manual
        # Force a revision even when a deterministic rerun yields an identical result.
        draft.revision = (draft.revision or 0) + 1
        db.add(Audit(tenant=scope.tenant, actor=scope.username, operation="solver_baseline",
                     target=key, before=None, after={"revision": draft.revision, "result": result}))
        try:
            db.commit()
        except (IntegrityError, StaleDataError) as exc:
            db.rollback()
            raise HTTPException(409, "stale_revision") from exc
        return result

    @app.put("/api/dispatch/{day}")
    def move_shipment(day: date, move: DraftMove, scope: Scope, db: DB):
        if not development or not permits(scope.role, "dispatch_plan") or scope.tenant != "dev-food":
            raise HTTPException(403, "dispatch_policy_pending")
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        key = day.isoformat()
        draft = db.get(DispatchDraft, (scope.tenant, key))
        if draft and draft.confirmed:
            raise HTTPException(409, "shipment_confirmed")
        if move.revision != (draft.revision if draft else 0):
            raise HTTPException(409, "stale_revision")
        shipment = next((row for row in draft_shipments(db, scope.tenant, key) if row["key"] == move.shipment_id), None)
        if shipment is None:
            raise HTTPException(404, "shipment_not_found")
        shipped = [line for event in active_confirmations(db, scope.tenant, key) for line in event.actuals]
        if any(line["key"] == move.shipment_id or (move.vehicle_id is not None and line["vehicle_id"] == move.vehicle_id)
               for line in shipped):
            raise HTTPException(409, "shipment_vehicle_dispatched")
        if move.vehicle_id is not None:
            vehicle = db.get(Master, move.vehicle_id)
            if not vehicle or vehicle.tenant != scope.tenant or vehicle.kind != "vehicle" or not vehicle.active:
                raise HTTPException(422, "vehicle_unavailable")
            capacity = dispatch_vehicles(db, scope.tenant, [vehicle])[0]
            store = db.scalar(select(Master).where(
                Master.tenant == scope.tenant, Master.kind == "store", Master.active,
                Master.owner_scope == shipment["owner"], Master.code == shipment["store_code"],
            ))
            bounds = store.attributes if store else {}
            pin_code = bounds.get("map_pin_code")
            if isinstance(pin_code, str) and pin_code.strip():
                pin = db.scalar(select(Master).where(
                    Master.tenant == scope.tenant, Master.kind == "map-pin", Master.active,
                    Master.owner_scope == "", Master.code == pin_code.strip(),
                ))
                if pin:
                    bounds = resolve_pin_attributes(bounds, pin.attributes)
            limits = [(name, bounds.get(name)) for name in ("minT", "maxT") if bounds.get(name) is not None]
            if limits and not capacity["no_limit"]:
                tons = (capacity["capacity"] or {}).get("tons")
                try:
                    fits = tons is not None and all(
                        tons >= float(value) if name == "minT" else tons <= float(value)
                        for name, value in limits
                    )
                except (TypeError, ValueError, OverflowError):
                    fits = False
                if not fits:
                    raise HTTPException(422, "vehicle_size_incompatible")
        assignments = dict(draft.assignments) if draft else {}
        previous = saved_assignments(draft).get(move.shipment_id)
        if move.shipment_id in assignments and assignments[move.shipment_id] == move.vehicle_id:
            return {"revision": move.revision}
        assignments[move.shipment_id] = move.vehicle_id
        if draft is None:
            draft = DispatchDraft(tenant=scope.tenant, day=key, assignments=assignments)
            db.add(draft)
        else:
            draft.assignments = assignments
            draft.manual_orders = {
                vehicle: remaining for vehicle, keys in draft.manual_orders.items()
                if (remaining := [key for key in keys if key != move.shipment_id or int(vehicle) == move.vehicle_id])
            }
            if draft.solver_result:
                draft.solver_result = {**draft.solver_result, "stale": True}
        db.add(Audit(
            tenant=scope.tenant, actor=scope.username, operation="draft_move",
            target=f"{key}:{move.shipment_id}", before={"vehicle_id": previous},
            after={"vehicle_id": move.vehicle_id, "revision": move.revision + 1},
        ))
        try:
            db.commit()
        except (IntegrityError, StaleDataError) as exc:
            db.rollback()
            raise HTTPException(409, "stale_revision") from exc
        return {"revision": draft.revision}

    @app.post("/api/dispatch/{day}/vehicles/{vehicle_id}/unassign")
    def unassign_vehicle(day: date, vehicle_id: int, body: SolveRequest, scope: Scope, db: DB):
        if not development or not permits(scope.role, "dispatch_plan") or scope.tenant != "dev-food":
            raise HTTPException(403, "dispatch_policy_pending")
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        key = day.isoformat()
        draft = db.get(DispatchDraft, (scope.tenant, key))
        if not draft or draft.revision != body.revision:
            raise HTTPException(409, "stale_revision")
        if draft.confirmed:
            raise HTTPException(409, "shipment_confirmed")
        shipped = [line for event in active_confirmations(db, scope.tenant, key) for line in event.actuals]
        if any(line["vehicle_id"] == vehicle_id for line in shipped):
            raise HTTPException(409, "shipment_vehicle_dispatched")
        assigned = saved_assignments(draft)
        removed = {row["key"] for row in draft_shipments(db, scope.tenant, key)
                   if assigned.get(row["key"]) == vehicle_id}
        if not removed:
            return {"revision": draft.revision, "removed": 0}
        if any(line["key"] in removed for line in shipped):
            raise HTTPException(409, "shipment_vehicle_dispatched")
        draft.assignments = {**draft.assignments, **dict.fromkeys(removed)}
        draft.manual_orders = {vehicle: remaining for vehicle, keys in draft.manual_orders.items()
                               if (remaining := [key for key in keys if key not in removed])}
        if draft.solver_result:
            draft.solver_result = {**draft.solver_result, "stale": True}
        db.add(Audit(tenant=scope.tenant, actor=scope.username, operation="draft_unassign_vehicle",
                     target=f"{key}:{vehicle_id}", before={"keys": sorted(removed)},
                     after={"revision": draft.revision + 1}))
        try:
            db.commit()
        except (IntegrityError, StaleDataError) as exc:
            db.rollback()
            raise HTTPException(409, "stale_revision") from exc
        return {"revision": draft.revision, "removed": len(removed)}

    @app.put("/api/dispatch/{day}/order")
    def change_order(day: date, body: DraftOrder, scope: Scope, db: DB):
        if not development or not permits(scope.role, "dispatch_plan") or scope.tenant != "dev-food":
            raise HTTPException(403, "dispatch_policy_pending")
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        key = day.isoformat()
        draft = db.get(DispatchDraft, (scope.tenant, key))
        if not draft or draft.revision != body.revision:
            raise HTTPException(409, "stale_revision")
        if draft.confirmed:
            raise HTTPException(409, "shipment_confirmed")
        if any(line["vehicle_id"] == body.vehicle_id for event in active_confirmations(db, scope.tenant, key)
               for line in event.actuals):
            raise HTTPException(409, "shipment_vehicle_dispatched")
        vehicle = db.get(Master, body.vehicle_id)
        if not vehicle or vehicle.tenant != scope.tenant or vehicle.kind != "vehicle" or not vehicle.active:
            raise HTTPException(422, "vehicle_unavailable")
        keys = body.shipment_ids
        if keys:
            assignments = saved_assignments(draft)
            current = {row["key"] for row in draft_shipments(db, scope.tenant, key)
                       if assignments.get(row["key"]) == body.vehicle_id}
            if set(keys) != current or len(keys) != len(current):
                raise HTTPException(422, "dispatch_order_invalid")
        vehicle_key = str(body.vehicle_id)
        orders = dict(draft.manual_orders)
        previous = orders.get(vehicle_key, [])
        if previous == keys:
            return {"revision": draft.revision}
        if keys:
            orders[vehicle_key] = keys
        else:
            orders.pop(vehicle_key, None)
            automatic = {stop["key"] for route in (draft.solver_result or {}).get("routes", [])
                         if route["feasible"] and route["vehicle_id"] == body.vehicle_id for stop in route["stops"]}
            retained = {key: body.vehicle_id for key in previous if key not in automatic and key not in draft.assignments}
            if retained:
                draft.assignments = {**draft.assignments, **retained}
            if draft.solver_result:
                draft.solver_result = {**draft.solver_result, "stale": True}
        draft.manual_orders = orders
        db.add(Audit(tenant=scope.tenant, actor=scope.username, operation="dispatch_order",
                     target=f"{key}:{vehicle_key}", before={"shipment_ids": previous},
                     after={"shipment_ids": keys, "revision": body.revision + 1}))
        try:
            db.commit()
        except (IntegrityError, StaleDataError) as exc:
            db.rollback()
            raise HTTPException(409, "stale_revision") from exc
        return {"revision": draft.revision}
