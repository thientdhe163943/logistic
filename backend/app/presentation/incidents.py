from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.permissions import permits
from app.infrastructure.db import Audit, Master, Membership, OperationsEntry, ShipmentEvent, StockReceipt, Tenant, timestamp


class Incident(BaseModel):
    day: date
    notes: str = Field(default="", max_length=500)
    evidence_reference: str = Field(default="", max_length=240)
    revision: int | None = Field(default=None, ge=1)


class Damage(Incident):
    product_id: int = Field(gt=0)
    lot: str = Field(min_length=1, max_length=100)
    origin: Literal["warehouse", "transport"]
    category: Literal["damage", "soiled", "quantity_error", "expired"]
    cause: Literal["handling", "transport", "receiving", "unknown"]
    responsibility: Literal["company", "carrier", "owner", "unknown"] = "unknown"
    receipt_id: int | None = Field(default=None, gt=0)
    shipment_event_id: int | None = Field(default=None, gt=0)
    shipment_key: str | None = Field(default=None, pattern=r"^\d+:\d+$", max_length=48)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=3)
    insurance_required: bool = False


class Claim(Incident):
    damage_id: int = Field(gt=0)
    reference: str = Field(min_length=1, max_length=80)
    insurer: str = Field(min_length=1, max_length=160)
    requested_amount: Decimal | None = Field(default=None, ge=0, max_digits=18, decimal_places=2)
    approved_amount: Decimal | None = Field(default=None, ge=0, max_digits=18, decimal_places=2)
    status: Literal["draft", "under_review", "approved", "rejected"] = "draft"


def view(row):
    return {"id": row.id, **row.data, "revision": row.revision, "updated_at": row.updated_at, "actor": row.actor}


def register_incidents(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]
    Kind = Literal["damage", "insurance"]

    def scoped(scope, kind):
        return select(OperationsEntry).where(OperationsEntry.tenant == scope.tenant, OperationsEntry.kind == kind)

    def find(scope, db, kind, key):
        row = db.scalar(scoped(scope, kind).where(OperationsEntry.id == key))
        if not row:
            raise HTTPException(404, "incident_missing")
        return row

    def damage_data(scope, db, body, data):
        product = db.scalar(select(Master).where(Master.tenant == scope.tenant, Master.kind == "product",
                                                Master.id == body.product_id, Master.active))
        if not product or not product.owner_scope:
            raise HTTPException(422, "incident_invalid_source")
        data.update(owner=product.owner_scope, product=product.name, valuation_status="MISSING_PRICE",
                    valuation_amount=None, location_id=None)
        if body.origin == "warehouse":
            receipt = db.scalar(select(StockReceipt).where(
                StockReceipt.id == body.receipt_id, StockReceipt.tenant == scope.tenant,
                StockReceipt.owner == product.owner_scope, StockReceipt.product_id == product.id,
                StockReceipt.lot == body.lot, StockReceipt.received_on <= body.day.isoformat(),
            ))
            if not receipt or body.shipment_event_id or body.shipment_key or body.quantity > receipt.quantity:
                raise HTTPException(422, "incident_invalid_source")
            data["location_id"] = receipt.location_id
        else:
            event = db.scalar(select(ShipmentEvent).where(
                ShipmentEvent.tenant == scope.tenant, ShipmentEvent.id == body.shipment_event_id,
                ShipmentEvent.kind == "confirm", ShipmentEvent.day <= body.day.isoformat(),
            ))
            if body.receipt_id or not event or not any(
                line.get("key") == body.shipment_key and line.get("owner") == product.owner_scope
                and line.get("product_code") == product.code and line.get("lot") == body.lot
                and body.quantity <= Decimal(str(line.get("quantity", 0))) for line in event.actuals
            ):
                raise HTTPException(422, "incident_invalid_source")
        price = product.attributes.get("development_damage_case_price_jpy")
        if isinstance(price, str):
            try:
                unit_price = Decimal(price)
                if unit_price.is_finite() and 0 < unit_price <= 10**12:
                    data.update(valuation_status="DEVELOPMENT_ESTIMATE",
                                valuation_amount=str(unit_price * body.quantity), valuation_currency="JPY")
            except InvalidOperation:
                pass

    def persist(scope, db, kind, body, identity=None):
        if not development or not permits(scope.role, "incidents_write"):
            raise HTTPException(403, "permission_denied")
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        row = find(scope, db, kind, identity) if identity is not None else None
        if row and row.revision != body.revision:
            raise HTTPException(409, "stale_revision")
        data = body.model_dump(mode="json", exclude={"revision"})
        key = row.record_key if row else uuid4().hex
        if isinstance(body, Damage):
            damage_data(scope, db, body, data)
        else:
            damage = find(scope, db, "damage", body.damage_id)
            key = body.reference.strip().casefold()
            if not key or len(key) > 80 or not body.insurer.strip() or (
                (body.status == "approved") != (body.approved_amount is not None)
            ):
                raise HTTPException(422, "incident_invalid_claim")
            data["owner"] = damage.data["owner"]
        before = view(row) if row else None
        if row:
            row.revision += 1
        else:
            row = OperationsEntry(tenant=scope.tenant, kind=kind)
            db.add(row)
        row.data, row.day, row.record_key = data, data["day"], key
        row.actor, row.updated_at = scope.username, timestamp()
        try:
            db.flush()
            after = view(row)
            db.add(Audit(tenant=scope.tenant, actor=scope.username, operation=f"incident_{kind}",
                         target=str(row.id), before=before, after=after))
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(409, "incident_conflict") from exc
        return after

    @app.get("/api/incidents/{kind}")
    def entries(kind: Kind, scope: Scope, db: DB, start: date, end: date):
        if not 0 <= (end - start).days <= 365:
            raise HTTPException(422, "warehouse_invalid_period")
        return [view(row) for row in db.scalars(scoped(scope, kind).where(
            OperationsEntry.day.between(start.isoformat(), end.isoformat())
        ).order_by(OperationsEntry.day.desc(), OperationsEntry.id.desc()))]

    @app.get("/api/incidents/{kind}/{identity}/history")
    def history(kind: Kind, identity: int, scope: Scope, db: DB):
        find(scope, db, kind, identity)
        return [row.after for row in db.scalars(select(Audit).where(
            Audit.tenant == scope.tenant, Audit.operation == f"incident_{kind}", Audit.target == str(identity)
        ).order_by(Audit.id))]

    @app.post("/api/incidents/damage", status_code=201)
    def create_damage(body: Damage, scope: Scope, db: DB):
        return persist(scope, db, "damage", body)

    @app.put("/api/incidents/damage/{identity}")
    def update_damage(identity: int, body: Damage, scope: Scope, db: DB):
        return persist(scope, db, "damage", body, identity)

    @app.post("/api/incidents/insurance", status_code=201)
    def create_claim(body: Claim, scope: Scope, db: DB):
        return persist(scope, db, "insurance", body)

    @app.put("/api/incidents/insurance/{identity}")
    def update_claim(identity: int, body: Claim, scope: Scope, db: DB):
        return persist(scope, db, "insurance", body, identity)
