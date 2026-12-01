from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.infrastructure.db import Audit, DispatchDraft, Membership, ShipmentEvent, Tenant, timestamp
from app.presentation.dispatch import draft_shipments


class Proposal(BaseModel):
    day: date
    key: str = Field(pattern=r"^\d+:\d+$", max_length=48)
    slip: str = Field(default="", max_length=80)
    line: str = Field(default="", max_length=80)
    action: Literal["correction", "cancellation"]
    quantity: Decimal | None = Field(default=None, gt=0, max_digits=18, decimal_places=3)
    delivery_day: date | None = None
    reason: str = Field(min_length=1, max_length=500)


class Review(BaseModel):
    decision: Literal["accepted", "rejected"]
    reason: str = Field(min_length=1, max_length=500)


def register_shipment_changes(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    def authorize(scope, db):
        if not development or scope.role != "admin":
            raise HTTPException(403, "permission_denied")
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())

    def query(scope, operation):
        return select(Audit).where(Audit.tenant == scope.tenant, Audit.operation == operation)

    def make_proposal(body, scope, db):
        day = body.day.isoformat()
        source = next((row for row in draft_shipments(db, scope.tenant, day) if row["key"] == body.key), None)
        if source is None:
            raise HTTPException(404, "shipment_change_source_missing")
        original = {"quantity": str(source["quantity"]), "day": day, "store_code": source["store_code"]}
        changes = {}
        if body.action == "correction":
            if body.quantity is not None and body.quantity != Decimal(original["quantity"]):
                changes["quantity"] = str(body.quantity)
            if body.delivery_day and body.delivery_day != body.day:
                changes["day"] = body.delivery_day.isoformat()
            if not changes:
                raise HTTPException(422, "shipment_change_empty")
        elif body.quantity is not None or body.delivery_day is not None:
            raise HTTPException(422, "shipment_change_empty")
        if not body.reason.strip():
            raise HTTPException(422, "shipment_change_empty")
        draft = db.get(DispatchDraft, (scope.tenant, day))
        confirmed = bool(draft and draft.confirmed) or db.scalar(select(ShipmentEvent.id).where(
            ShipmentEvent.tenant == scope.tenant, ShipmentEvent.day == day, ShipmentEvent.kind == "confirm",
        ).limit(1)) is not None
        return {"key": body.key, "owner": source["owner"], "slip": body.slip, "line": body.line,
                "action": body.action, "original": original, "updated": {**original, **changes},
                "changed_fields": list(changes) if changes else ["cancellation"], "reason": body.reason.strip(),
                "impacts": ["dispatch", "inventory", "billing"] if confirmed else ["dispatch"] if draft else ["import"],
                "stage": "confirmation_history" if confirmed else "draft" if draft else "before_dispatch",
                "policy": "development_c13_pending", "source_batch_id": int(body.key.split(":")[0])}

    @app.post("/api/shipments/changes/preview")
    def preview(body: Proposal, scope: Scope, db: DB):
        return make_proposal(body, scope, db)

    @app.post("/api/shipments/changes", status_code=201)
    def create(body: Proposal, scope: Scope, db: DB):
        authorize(scope, db)
        data = make_proposal(body, scope, db)
        row = Audit(tenant=scope.tenant, operation="shipment_change", actor=scope.username, target=body.key, after=data)
        db.add(row)
        db.commit()
        return {"id": row.id, **data}

    @app.get("/api/shipments/changes")
    def history(scope: Scope, db: DB, offset: Annotated[int, Query(ge=0)] = 0):
        rows = list(db.scalars(query(scope, "shipment_change").order_by(Audit.id.desc()).offset(offset).limit(50)))
        reviews = {row.target: row.after for row in db.scalars(query(scope, "shipment_change_review").where(
            Audit.target.in_([str(row.id) for row in rows])
        ))}
        return [{"id": row.id, "actor": row.actor, "at": row.at, **row.after, "review": reviews.get(str(row.id))}
                for row in rows]

    @app.post("/api/shipments/changes/{identity}/review")
    def review(identity: int, body: Review, scope: Scope, db: DB):
        authorize(scope, db)
        if not body.reason.strip():
            raise HTTPException(422, "shipment_change_empty")
        if not db.scalar(query(scope, "shipment_change").where(Audit.id == identity)):
            raise HTTPException(404, "shipment_change_source_missing")
        if db.scalar(query(scope, "shipment_change_review").where(Audit.target == str(identity))):
            raise HTTPException(409, "stale_revision")
        result = {"decision": body.decision, "reason": body.reason.strip(), "actor": scope.username, "at": timestamp()}
        db.add(Audit(tenant=scope.tenant, operation="shipment_change_review", actor=scope.username,
                     target=str(identity), after=result))
        db.commit()
        return result
