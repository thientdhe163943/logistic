from dataclasses import replace
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Annotated

from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import aliased

from app.permissions import permits
from app.infrastructure.db import Audit, DispatchDraft, Master, Membership, ShipmentEvent, StockMovement, StockReceipt, Tenant
from app.presentation.dispatch import active_confirmations, draft_shipments, saved_assignments
from app.domain.allocation import StockLot, allocate_pick
from app.application.warehouse_hierarchy import hierarchy

LOCATION_OWNERS = {"sanko", "ace", "otsuka"}


def movement_totals(db, tenant):
    return dict(db.execute(
        select(StockMovement.receipt_id, func.sum(StockMovement.delta))
        .join(ShipmentEvent, ShipmentEvent.id == StockMovement.event_id)
        .where(ShipmentEvent.tenant == tenant).group_by(StockMovement.receipt_id)
    ).all())


def latest_confirmation(db, tenant, day):
    return db.scalar(select(ShipmentEvent).where(
        ShipmentEvent.tenant == tenant, ShipmentEvent.day == day, ShipmentEvent.kind == "confirm",
    ).order_by(ShipmentEvent.source_revision.desc()).limit(1))


class ReceiptInput(BaseModel):
    reference: str = Field(min_length=1, max_length=80, pattern=r"^\S+$")
    product_id: int = Field(gt=0)
    location_id: int = Field(gt=0)
    lot: str = Field(min_length=1, max_length=100, pattern=r"\S")
    expires_on: date | None = None
    received_on: date
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=3)


def picking_preview(db, tenant, day, draft, *, external_keys=(), shipment_keys=None):
    assignments = saved_assignments(draft)
    eligible_keys = assignments.keys() | set(external_keys)
    if shipment_keys is not None:
        eligible_keys &= shipment_keys
    if not eligible_keys:
        return []
    movement = movement_totals(db, tenant)
    products = {(p.owner_scope, p.code): p for p in db.scalars(select(Master).where(
        Master.tenant == tenant, Master.kind == "product", Master.active,
    ))}
    location = aliased(Master)
    records = db.execute(select(StockReceipt, location).join(location, location.id == StockReceipt.location_id)
                         .where(StockReceipt.tenant == tenant, StockReceipt.received_on <= day,
                                location.tenant == tenant, location.active)
                         .order_by(StockReceipt.id))
    pools, details, unconfigured = {}, {}, set()
    for receipt, position in records:
        kind = position.attributes.get("stock_kind")
        sequence = position.attributes.get("picking_sequence")
        if kind not in ("pallet", "loose") or type(sequence) is not int or sequence < 0:
            unconfigured.add((receipt.owner, receipt.product_id))
            continue
        key = str(receipt.id)
        details[key] = (receipt, position)
        pools.setdefault((receipt.owner, receipt.product_id), {})[key] = StockLot(
            key, receipt.lot, receipt.quantity + movement.get(receipt.id, 0),
            date.fromisoformat(receipt.expires_on) if receipt.expires_on else None,
            date.fromisoformat(receipt.received_on), sequence, kind == "loose",
        )
    output = []
    for line in draft_shipments(db, tenant, day):
        vehicle = assignments.get(line["key"])
        if line["key"] not in eligible_keys or line["owner"] not in LOCATION_OWNERS:
            continue
        product = products.get((line["owner"], line["product_code"]))
        row = {"key": line["key"], "vehicle_id": vehicle, "owner": line["owner"], "destination": line["store_name"],
               "product_code": line["product_code"], "quantity": line["quantity"], "picks": [], "warnings": []}
        output.append(row)
        if not product:
            row["warnings"].append("missing_product")
            continue
        if (line["owner"], product.id) in unconfigured:
            row["warnings"].append("unconfigured_stock_location")
        try:
            cases = Decimal(str(product.attributes.get("cases_per_pallet", 0)))
            if not cases.is_finite() or cases < 0:
                raise ValueError
            pool = pools.get((line["owner"], product.id), {})
            result = allocate_pick(pool.values(), Decimal(line["quantity"]), cases_per_pallet=cases,
                                   designated_lot=line["lot"])
        except (InvalidOperation, ValueError):
            row["warnings"].append("invalid_pick_configuration")
            continue
        for pick in result.picks:
            receipt, position = details[pick.stock_id]
            row["picks"].append({"receipt_id": receipt.id, "location": position.code, "lot": receipt.lot,
                                 "quantity": str(pick.quantity), "mode": pick.mode})
            lot = pool[pick.stock_id]
            pool[pick.stock_id] = replace(lot, quantity=lot.quantity - pick.quantity)
        row["shortage"] = str(result.shortage)
        row["designated_lot_shortage"] = str(result.designated_lot_shortage)
    return output


def register_warehouse(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    def can_receive(scope):
        return development and permits(scope.role, "stock_receive") and scope.tenant == "dev-food"

    @app.get("/api/warehouse/picking-preview/{day}")
    def preview(day: date, scope: Scope, db: DB, revision: Annotated[int, Query(ge=0)]):
        if not development or not permits(scope.role, "picking_read") or scope.tenant != "dev-food":
            raise HTTPException(403, "warehouse_policy_pending")
        key = day.isoformat()
        draft = db.get(DispatchDraft, (scope.tenant, key))
        if revision != (draft.revision if draft else 0):
            raise HTTPException(409, "stale_revision")
        actuals = {row["key"]: row for event in active_confirmations(db, scope.tenant, key) for row in event.actuals}
        picks = [row["allocation"] for row in actuals.values() if row.get("allocation")]
        if draft and not draft.confirmed:
            pending = {row["key"] for row in draft_shipments(db, scope.tenant, key)} - actuals.keys()
            picks.extend(picking_preview(db, scope.tenant, key, draft, shipment_keys=pending))
        return picks

    @app.get("/api/warehouse/hierarchy")
    def tree(scope: Scope, db: DB):
        return hierarchy(db, scope.tenant)

    @app.get("/api/warehouse")
    def stock(scope: Scope, db: DB, owner: Annotated[str, Query(max_length=80)] = "",
              q: Annotated[str, Query(max_length=160)] = "", offset: Annotated[int, Query(ge=0)] = 0,
              node_id: Annotated[int | None, Query(gt=0)] = None):
        product, location, warehouse = (aliased(Master) for _ in range(3))
        query = (select(StockReceipt, product.name, location.code, warehouse.name)
                 .join(product, product.id == StockReceipt.product_id)
                 .join(location, location.id == StockReceipt.location_id)
                 .join(warehouse, warehouse.id == StockReceipt.warehouse_id)
                 .where(StockReceipt.tenant == scope.tenant))
        if owner:
            query = query.where(StockReceipt.owner == owner)
        if node_id is not None:
            def flatten(groups):
                for node in groups:
                    yield node
                    yield from flatten(node["children"])

            node = next((item for item in flatten(hierarchy(db, scope.tenant)) if item["id"] == node_id), None)
            if node is None:
                raise HTTPException(404, "warehouse_node_missing")
            if node["kind"] == "warehouse":
                query = query.where(StockReceipt.warehouse_id == node_id)
            else:
                locations = [item["id"] for item in flatten([node]) if item["kind"] == "warehouse-location"]
                query = query.where(StockReceipt.location_id.in_(locations))
        if q:
            query = query.where(product.name.contains(q, autoescape=True) | product.code.contains(q, autoescape=True)
                                | location.code.contains(q, autoescape=True) | StockReceipt.lot.contains(q, autoescape=True))
        records = list(db.execute(query.order_by(StockReceipt.id.desc()).offset(offset).limit(51)))
        movements = movement_totals(db, scope.tenant)
        return {"can_receive": can_receive(scope), "has_more": len(records) > 50, "items": [
            {"id": row.id, "reference": row.reference, "product": name, "location": position, "warehouse": warehouse_name,
             "owner": row.owner, "lot": row.lot, "quantity": str(row.quantity),
             "available": str(row.quantity + movements.get(row.id, 0)),
             "received_on": row.received_on, "expires_on": row.expires_on}
            for row, name, position, warehouse_name in records[:50]
        ]}

    @app.get("/api/warehouse/receipts/{receipt_id}/movements")
    def receipt_movements(receipt_id: int, scope: Scope, db: DB,
                          offset: Annotated[int, Query(ge=0)] = 0):
        receipt = db.scalar(select(StockReceipt).where(
            StockReceipt.tenant == scope.tenant, StockReceipt.id == receipt_id,
        ))
        if not receipt:
            raise HTTPException(404, "stock_receipt_missing")
        movements = list(db.execute(
            select(StockMovement, ShipmentEvent).join(ShipmentEvent, ShipmentEvent.id == StockMovement.event_id)
            .where(StockMovement.receipt_id == receipt_id, ShipmentEvent.tenant == scope.tenant)
            .order_by(StockMovement.id.desc()).offset(offset).limit(51)
        ))
        return {"receipt": {"reference": receipt.reference, "lot": receipt.lot,
                            "received_on": receipt.received_on, "quantity": str(receipt.quantity)},
                "has_more": len(movements) > 50, "items": [
                    {"id": movement.id, "kind": event.kind, "day": event.day, "actor": event.actor,
                     "quantity": str(movement.delta), "shipment_key": movement.shipment_key,
                     "reverses_id": movement.reverses_id}
                    for movement, event in movements[:50]
                ]}

    @app.get("/api/warehouse/daily/{day}")
    def daily(day: date, scope: Scope, db: DB):
        key = day.isoformat()
        query = (select(StockReceipt.owner, StockReceipt.product_id, StockReceipt.received_on,
                        func.sum(StockReceipt.quantity))
                 .where(StockReceipt.tenant == scope.tenant, StockReceipt.received_on <= key)
                 .group_by(StockReceipt.owner, StockReceipt.product_id, StockReceipt.received_on))
        totals = {}
        for owner, product, received_on, quantity in db.execute(query):
            value = totals.setdefault((owner, product), {"opening": Decimal(0), "inbound": Decimal(0),
                                                         "outbound": Decimal(0), "reversal": Decimal(0)})
            value["inbound" if received_on == key else "opening"] += quantity
        stock_changes = db.execute(
            select(StockReceipt.owner, StockReceipt.product_id, ShipmentEvent.day, StockMovement.delta)
            .join(StockMovement, StockMovement.receipt_id == StockReceipt.id)
            .join(ShipmentEvent, ShipmentEvent.id == StockMovement.event_id)
            .where(StockReceipt.tenant == scope.tenant, ShipmentEvent.tenant == scope.tenant, ShipmentEvent.day <= key)
        )
        for owner, product, moved_on, delta in stock_changes:
            value = totals[owner, product]
            if moved_on < key:
                value["opening"] += delta
            elif delta < 0:
                value["outbound"] -= delta
            else:
                value["reversal"] += delta
        return [{"owner": owner, "product_id": product, "opening": str(value["opening"]),
                 "inbound": str(value["inbound"]), "outbound": str(value["outbound"]),
                 "reversal": str(value["reversal"]),
                 "closing": str(value["opening"] + value["inbound"] - value["outbound"] + value["reversal"])}
                for (owner, product), value in sorted(totals.items())]

    @app.post("/api/warehouse/receipts", status_code=201)
    def receive(body: ReceiptInput, scope: Scope, db: DB):
        if not can_receive(scope):
            raise HTTPException(403, "warehouse_policy_pending")
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())

        def master(identity, kind):
            record = db.get(Master, identity)
            if not record or record.tenant != scope.tenant or record.kind != kind or not record.active:
                raise HTTPException(422, "stock_master_unavailable")
            return record

        product = master(body.product_id, "product")
        position = master(body.location_id, "warehouse-location")
        warehouse = position.attributes.get("warehouse_id")
        if not isinstance(warehouse, int) or isinstance(warehouse, bool):
            raise HTTPException(422, "stock_master_unavailable")
        master(warehouse, "warehouse")
        if product.owner_scope not in LOCATION_OWNERS:
            raise HTTPException(422, "stock_owner_unsupported")
        row = StockReceipt(tenant=scope.tenant, warehouse_id=warehouse, owner=product.owner_scope,
                           **body.model_dump(mode="json", exclude={"quantity"}), quantity=body.quantity)
        db.add(row)
        try:
            db.flush()
            db.add(Audit(tenant=scope.tenant, actor=scope.username, operation="stock_receive",
                         target=f"receipt:{row.id}", before=None, after=body.model_dump(mode="json")))
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(409, "receipt_duplicate") from exc
        return {"id": row.id}
