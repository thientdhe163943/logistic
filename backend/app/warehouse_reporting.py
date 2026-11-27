import csv
from datetime import date
from decimal import Decimal
from io import StringIO
from typing import Annotated, Literal

from fastapi import Depends, HTTPException, Query, Response
from sqlalchemy import String, cast, func, literal, select, union_all

from app.db import Audit, Master, Membership, ShipmentEvent, StockMovement, StockReceipt
from app.warehouse import movement_totals


def validate_period(start, end):
    if not 0 <= (end - start).days <= 365:
        raise HTTPException(422, "warehouse_invalid_period")


def register_warehouse_reporting(app, database, tenant_access):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    @app.get("/api/warehouse/movements")
    def movements(scope: Scope, db: DB, start: date, end: date, owner: str = "", lot: str = "",
                  location_id: int | None = None, product_id: int | None = None, reference: str = "",
                  actor: str = "", kind: Literal["inbound", "outbound", "reversal"] | None = None,
                  offset: Annotated[int, Query(ge=0)] = 0, export: bool = False):
        validate_period(start, end)
        common = (StockReceipt.reference, StockReceipt.owner, StockReceipt.lot, StockReceipt.product_id,
                  StockReceipt.location_id)
        receiver = select(Audit.actor).where(
            Audit.tenant == scope.tenant, Audit.operation == "stock_receive",
            Audit.target == literal("receipt:") + cast(StockReceipt.id, String),
        ).order_by(Audit.id).limit(1).scalar_subquery()
        inbound = select(
            StockReceipt.id.label("id"), literal("inbound").label("kind"), StockReceipt.received_on.label("day"),
            StockReceipt.quantity.label("quantity"), receiver.label("actor"),
            literal(None).label("shipment_key"), *common,
        ).where(StockReceipt.tenant == scope.tenant)
        outbound = select(
            StockMovement.id, literal("outbound"), ShipmentEvent.day, StockMovement.delta, ShipmentEvent.actor,
            StockMovement.shipment_key, *common,
        ).join(ShipmentEvent, ShipmentEvent.id == StockMovement.event_id).join(
            StockReceipt, StockReceipt.id == StockMovement.receipt_id
        ).where(StockReceipt.tenant == scope.tenant, ShipmentEvent.tenant == scope.tenant)
        ledger = union_all(inbound, outbound.where(ShipmentEvent.kind == "confirm"),
                           outbound.with_only_columns(
                               StockMovement.id, literal("reversal"), ShipmentEvent.day, StockMovement.delta,
                               ShipmentEvent.actor, StockMovement.shipment_key, *common,
                           ).where(ShipmentEvent.kind == "undo")).subquery()
        query = select(ledger).where(ledger.c.day.between(start.isoformat(), end.isoformat()))
        for column, value in ((ledger.c.owner, owner), (ledger.c.lot, lot), (ledger.c.kind, kind),
                              (ledger.c.reference, reference), (ledger.c.actor, actor),
                              (ledger.c.location_id, location_id), (ledger.c.product_id, product_id)):
            if value:
                query = query.where(column == value)
        ordered = query.order_by(ledger.c.day.desc(), ledger.c.kind, ledger.c.id.desc())
        rows = [dict(row) for row in db.execute(ordered.offset(0 if export else offset)
                                               .limit(10_001 if export else 51)).mappings()]
        for row in rows:
            row["quantity"] = str(row["quantity"])
        if not export:
            return {"items": rows[:50], "has_more": len(rows) > 50}
        if len(rows) > 10_000:
            raise HTTPException(422, "warehouse_export_limit")
        output = StringIO()
        writer = csv.DictWriter(output, fieldnames=list(ledger.c.keys()))
        writer.writeheader()
        for row in rows:
            for key in ("actor", "reference", "owner", "lot", "shipment_key"):
                value = row[key]
                if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
                    row[key] = "'" + value
            writer.writerow(row)
        return Response("\ufeff" + output.getvalue(), media_type="text/csv",
                        headers={"Content-Disposition": 'attachment; filename="warehouse-movements.csv"'})

    @app.get("/api/warehouse/abc")
    def abc(scope: Scope, db: DB, start: date, end: date, owner: str,
            a_threshold: Annotated[int, Query(ge=1, le=98)] = 70,
            b_threshold: Annotated[int, Query(ge=2, le=99)] = 90, warehouse_id: int | None = None):
        validate_period(start, end)
        if not owner.strip() or a_threshold >= b_threshold:
            raise HTTPException(422, "warehouse_invalid_abc")
        reversed_ids = select(ShipmentEvent.reverses_id).where(
            ShipmentEvent.tenant == scope.tenant, ShipmentEvent.kind == "undo", ShipmentEvent.reverses_id.is_not(None),
        )
        activity = select(
            StockReceipt.product_id, StockMovement.event_id, StockMovement.shipment_key,
        ).join(StockMovement, StockMovement.receipt_id == StockReceipt.id).join(
            ShipmentEvent, ShipmentEvent.id == StockMovement.event_id,
        ).where(
            StockReceipt.tenant == scope.tenant, StockReceipt.owner == owner, ShipmentEvent.tenant == scope.tenant,
            ShipmentEvent.kind == "confirm", StockMovement.delta < 0, ShipmentEvent.id.not_in(reversed_ids),
            ShipmentEvent.day.between(start.isoformat(), end.isoformat()),
        )
        if warehouse_id is not None:
            activity = activity.where(StockReceipt.warehouse_id == warehouse_id)
        deduped = activity.distinct().subquery()
        counts = dict(db.execute(select(deduped.c.product_id, func.count()).group_by(deduped.c.product_id)).all())
        products = db.scalars(select(Master).where(Master.tenant == scope.tenant, Master.kind == "product",
                                                   Master.owner_scope == owner))
        if warehouse_id is not None:
            product_ids = set(db.scalars(select(StockReceipt.product_id).where(
                StockReceipt.tenant == scope.tenant, StockReceipt.owner == owner,
                StockReceipt.warehouse_id == warehouse_id,
            ).distinct()))
            products = (product for product in products if product.id in product_ids)
        ordered = sorted(products, key=lambda item: (-counts.get(item.id, 0), item.code, item.id))
        total = sum(counts.values())
        cumulative = 0
        previous = None
        group = "no_activity"
        items = []
        for product in ordered:
            count = counts.get(product.id, 0)
            if count == 0:
                group = "no_activity"
            elif previous != count:
                group = ("A" if cumulative * 100 < a_threshold * total
                         else "B" if cumulative * 100 < b_threshold * total else "C")
            cumulative += count
            items.append({"product_id": product.id, "code": product.code, "name": product.name, "count": count,
                          "class": group, "cumulative_percent": str(round(Decimal(cumulative) * 100 / total, 2))
                          if total else None})
            previous = count
        return {"policy": "development-outbound-line-frequency-v1", "total": total, "items": items}

    @app.get("/api/warehouse/storage-recommendations")
    def recommendations(scope: Scope, db: DB, start: date, end: date, owner: str, warehouse_id: int):
        validate_period(start, end)
        policy = db.scalar(select(Master).where(
            Master.tenant == scope.tenant, Master.kind == "business-config",
            Master.code == "storage-recommendations", Master.active,
        ))
        if not policy or policy.attributes.get("policy") != "development-unit-capacity-v1":
            return {"status": "configuration_required", "items": []}
        rows = abc(scope, db, start, end, owner, 70, 90, warehouse_id)["items"]
        classes = {row["product_id"]: row for row in rows if row["class"] in ("A", "B", "C")}
        locations = list(db.scalars(select(Master).where(
            Master.tenant == scope.tenant, Master.kind == "warehouse-location", Master.active,
        ).order_by(Master.code, Master.id)))
        locations = {location.id: location for location in locations
                     if location.attributes.get("warehouse_id") == warehouse_id}
        balances = movement_totals(db, scope.tenant)
        occupied = set()
        candidates = []
        for receipt in db.scalars(select(StockReceipt).where(
            StockReceipt.tenant == scope.tenant, StockReceipt.warehouse_id == warehouse_id,
        ).order_by(StockReceipt.id)):
            quantity = receipt.quantity + balances.get(receipt.id, 0)
            if quantity <= 0:
                continue
            occupied.add(receipt.location_id)
            if receipt.owner == owner and receipt.product_id in classes and receipt.location_id in locations:
                candidates.append((receipt, quantity))

        def compatible(location, receipt, quantity, abc_class, temperature):
            attributes = location.attributes
            capacity = attributes.get("capacity_units")
            return (
                type(capacity) is int and 0 < quantity <= capacity
                and attributes.get("storage_class") == abc_class and attributes.get("available") is True
                and attributes.get("allowed_owner") == receipt.owner
                and attributes.get("allowed_product_id") == receipt.product_id
                and attributes.get("allowed_lot") == receipt.lot
                and attributes.get("temperature_zone") == temperature
            )

        items = []
        for receipt, quantity in candidates:
            current = locations[receipt.location_id]
            abc_row = classes[receipt.product_id]
            current_class = current.attributes.get("storage_class")
            temperature = current.attributes.get("temperature_zone")
            if current_class not in ("A", "B", "C") or current_class == abc_row["class"]:
                continue
            if not isinstance(temperature, str) or not temperature:
                continue
            target = next((location for location in locations.values()
                           if location.id not in occupied and compatible(
                               location, receipt, quantity, abc_row["class"], temperature)), None)
            if target:
                occupied.add(target.id)
                items.append({"receipt_id": receipt.id, "product": abc_row["name"], "lot": receipt.lot,
                              "current_location": current.code, "proposed_location": target.code,
                              "class": abc_row["class"], "outbound_lines": abc_row["count"],
                              "required_units": str(quantity), "reason": "matching_storage_class"})
        return {"status": "development_preview", "items": items}
