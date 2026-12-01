import csv
from datetime import date
from decimal import Decimal
from io import StringIO
from typing import Annotated, Literal

from fastapi import Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import String, cast, func, literal, select, union_all

from app.infrastructure.db import Audit, Master, Membership, ShipmentEvent, StockMovement, StockReceipt, Tenant, timestamp
from app.presentation.warehouse import movement_totals


def validate_period(start, end):
    if not 0 <= (end - start).days <= 365:
        raise HTTPException(422, "warehouse_invalid_period")


class AnalysisInput(BaseModel):
    start: date
    end: date
    owner: str = Field(min_length=1, max_length=80)
    warehouse_id: int | None = Field(default=None, gt=0)
    a_threshold: int = Field(default=70, ge=1, le=98)
    b_threshold: int = Field(default=90, ge=2, le=99)


class ProposalInput(AnalysisInput):
    warehouse_id: int = Field(gt=0)
    receipt_id: int = Field(gt=0)


class ReviewInput(BaseModel):
    decision: Literal["approved", "rejected"]
    reason: str = Field(min_length=1, max_length=500)


def register_warehouse_reporting(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    @app.get("/api/warehouse/reconciliation")
    def reconciliation(scope: Scope, db: DB, start: date, end: date, owner: str = "",
                       product_id: int | None = None, warehouse_id: int | None = None,
                       location_id: int | None = None, lot: str = "", mismatches_only: bool = False):
        validate_period(start, end)
        query = select(StockReceipt).where(StockReceipt.tenant == scope.tenant,
                                           StockReceipt.received_on <= end.isoformat())
        for column, value in ((StockReceipt.owner, owner), (StockReceipt.product_id, product_id),
                              (StockReceipt.warehouse_id, warehouse_id), (StockReceipt.location_id, location_id),
                              (StockReceipt.lot, lot)):
            if value is not None and value != "":
                query = query.where(column == value)
        receipts = list(db.scalars(query.order_by(StockReceipt.id)))
        ids = [receipt.id for receipt in receipts]
        movements = db.execute(select(StockMovement, ShipmentEvent).join(
            ShipmentEvent, ShipmentEvent.id == StockMovement.event_id).where(
                StockMovement.receipt_id.in_(ids), ShipmentEvent.tenant == scope.tenant,
                ShipmentEvent.day <= end.isoformat()).order_by(ShipmentEvent.day, StockMovement.id)).all() if ids else []
        by_receipt = {receipt_id: [] for receipt_id in ids}
        for movement, event in movements:
            by_receipt[movement.receipt_id].append((movement, event))
        indexed = {movement.id: (movement, event) for movement, event in movements}
        orphaned = []
        if not any((owner, product_id, warehouse_id, location_id, lot)):
            orphaned = [{"movement_id": movement.id, "event_id": event.id, "day": event.day}
                        for movement, event in db.execute(select(StockMovement, ShipmentEvent)
                            .join(ShipmentEvent, ShipmentEvent.id == StockMovement.event_id)
                            .outerjoin(StockReceipt, (StockReceipt.id == StockMovement.receipt_id)
                                       & (StockReceipt.tenant == scope.tenant))
                            .where(ShipmentEvent.tenant == scope.tenant, StockReceipt.id.is_(None),
                                   ShipmentEvent.day.between(start.isoformat(), end.isoformat())))]
        items = []
        for receipt in receipts:
            prior = sum((movement.delta for movement, event in by_receipt[receipt.id]
                         if event.day < start.isoformat()), Decimal(0))
            opening = (receipt.quantity if receipt.received_on < start.isoformat() else Decimal(0)) + prior
            inbound = receipt.quantity if start.isoformat() <= receipt.received_on <= end.isoformat() else Decimal(0)
            outbound = Decimal(0)
            reversal = Decimal(0)
            warnings = []
            sources = []
            if any(event.day < receipt.received_on for _, event in by_receipt[receipt.id]):
                opening = None
                warnings.append("unknown_opening_balance")
            for movement, event in by_receipt[receipt.id]:
                if event.day < start.isoformat():
                    continue
                sources.append({"movement_id": movement.id, "event_id": event.id, "day": event.day,
                                "kind": event.kind, "delta": str(movement.delta)})
                if event.kind == "confirm":
                    outbound -= movement.delta
                    if movement.delta >= 0:
                        warnings.append("incorrect_outbound_quantity")
                elif event.kind == "undo":
                    reversal += movement.delta
                    if movement.reverses_id is None:
                        warnings.append("missing_reversal_reference")
                    else:
                        original = indexed.get(movement.reverses_id)
                        if not original or original[0].receipt_id != receipt.id or original[0].delta != -movement.delta or (
                            original[1].kind != "confirm" or original[1].id != event.reverses_id
                        ):
                            warnings.append("invalid_reversal_reference")
                else:
                    warnings.append("unexpected_movement_kind")
            expected = opening + inbound - outbound + reversal if opening is not None else None
            if expected is not None and expected < 0:
                warnings.append("negative_inventory")
            if not warnings and not mismatches_only:
                status = "INDEPENDENT_BALANCE_UNAVAILABLE"
            elif not warnings:
                continue
            else:
                status = "PENDING_REVIEW"
            items.append({"receipt_id": receipt.id, "reference": receipt.reference, "owner": receipt.owner,
                          "product_id": receipt.product_id, "lot": receipt.lot,
                          "warehouse_id": receipt.warehouse_id, "location_id": receipt.location_id,
                          "opening": str(opening) if opening is not None else None,
                          "inbound": str(inbound), "outbound": str(outbound),
                          "reversal": str(reversal), "expected_closing": str(expected) if expected is not None else None,
                          "recorded_closing": None, "difference": None, "status": status,
                          "warnings": sorted(set(warnings)), "sources": sources})
        return {"items": items, "balance_source": "derived_ledger_only",
                "comparison_status": "INDEPENDENT_BALANCE_UNAVAILABLE", "missing_receipt_sources": orphaned}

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
            b_threshold: Annotated[int, Query(ge=2, le=99)] = 90, warehouse_id: int | None = None,
            include_evidence: bool = False):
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
        evidence = {}
        if include_evidence:
            for product, event, key in db.execute(select(deduped).order_by(
                deduped.c.product_id, deduped.c.event_id, deduped.c.shipment_key
            )):
                evidence.setdefault(product, []).append({"event_id": event, "shipment_key": key})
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
            if include_evidence:
                items[-1]["evidence"] = evidence.get(product.id, [])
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

    def authorize_write(scope, db):
        if not development or scope.role != "admin":
            raise HTTPException(403, "permission_denied")
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())

    def logs(scope, operation):
        return select(Audit).where(Audit.tenant == scope.tenant, Audit.operation == operation)

    def save_log(scope, db, operation, target, data):
        row = Audit(tenant=scope.tenant, actor=scope.username, operation=operation, target=target, after=data)
        db.add(row)
        db.commit()
        return {"id": row.id, "actor": row.actor, "at": row.at, **data}

    @app.post("/api/warehouse/abc-history", status_code=201)
    def save_analysis(body: AnalysisInput, scope: Scope, db: DB):
        authorize_write(scope, db)
        result = abc(scope, db, body.start, body.end, body.owner, body.a_threshold, body.b_threshold, body.warehouse_id,
                     include_evidence=True)
        return save_log(scope, db, "warehouse_abc_snapshot", body.owner,
                        {"parameters": body.model_dump(mode="json"), "result": result})

    @app.get("/api/warehouse/abc-history")
    def analysis_history(scope: Scope, db: DB, owner: str = "", offset: Annotated[int, Query(ge=0)] = 0):
        query = logs(scope, "warehouse_abc_snapshot")
        if owner:
            query = query.where(Audit.target == owner)
        return [{"id": row.id, "actor": row.actor, "at": row.at, **row.after} for row in db.scalars(
            query.order_by(Audit.id.desc()).offset(offset).limit(20)
        )]

    @app.post("/api/warehouse/recommendation-history", status_code=201)
    def save_proposal(body: ProposalInput, scope: Scope, db: DB):
        authorize_write(scope, db)
        result = recommendations(scope, db, body.start, body.end, body.owner, body.warehouse_id)
        proposal = next((item for item in result["items"] if item["receipt_id"] == body.receipt_id), None)
        if not proposal:
            raise HTTPException(409, "warehouse_proposal_stale")
        return save_log(scope, db, "warehouse_proposal", str(body.receipt_id),
                        {"parameters": body.model_dump(mode="json"), "proposal": proposal})

    @app.get("/api/warehouse/recommendation-history")
    def proposal_history(scope: Scope, db: DB):
        rows = list(db.scalars(logs(scope, "warehouse_proposal").order_by(Audit.id.desc()).limit(20)))
        reviews = {row.target: row.after for row in db.scalars(logs(scope, "warehouse_proposal_review").where(
            Audit.target.in_([str(row.id) for row in rows])
        ))}
        return [{"id": row.id, "actor": row.actor, "at": row.at, **row.after, "review": reviews.get(str(row.id))}
                for row in rows]

    @app.post("/api/warehouse/recommendation-history/{proposal_id}/review")
    def review_proposal(proposal_id: int, body: ReviewInput, scope: Scope, db: DB):
        authorize_write(scope, db)
        reason = body.reason.strip()
        if not reason:
            raise HTTPException(422, "warehouse_review_reason_required")
        row = db.scalar(logs(scope, "warehouse_proposal").where(Audit.id == proposal_id))
        if not row:
            raise HTTPException(404, "warehouse_proposal_missing")
        if db.scalar(logs(scope, "warehouse_proposal_review").where(Audit.target == str(proposal_id))):
            raise HTTPException(409, "stale_revision")
        status = body.decision
        if status == "approved":
            data = ProposalInput.model_validate(row.after["parameters"])
            current = recommendations(scope, db, data.start, data.end, data.owner, data.warehouse_id)
            if row.after["proposal"] not in current["items"]:
                status = "stale"
        return save_log(scope, db, "warehouse_proposal_review", str(proposal_id),
                        {"status": status, "reason": reason, "reviewed_by": scope.username, "reviewed_at": timestamp()})
