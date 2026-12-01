from datetime import date
from typing import Annotated, Literal

from fastapi import Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import and_, or_, select

from app.infrastructure.db import Audit, Master, Membership, OperationsEntry, ResourceGrant, ShipmentEvent, Tenant, timestamp


RESOURCE_KINDS = ("vehicle", "driver")


def lock_resources(db, ids):
    return {row.id: row for row in db.scalars(select(Master).where(
        Master.id.in_(ids), Master.kind.in_(RESOURCE_KINDS),
    ).order_by(Master.id).with_for_update().execution_options(populate_existing=True))}


def available(resource, day):
    dates = resource.attributes.get("unavailable_dates")
    return resource.active and resource.attributes.get("available") is not False and not (
        isinstance(dates, list) and day in dates
    )


def usable(db, resource, tenant, kind, day):
    if not resource or resource.kind != kind:
        return False
    grant = db.get(ResourceGrant, (resource.id, tenant))
    return available(resource, day) and (resource.tenant == tenant or grant is not None and grant.permission == "use")


def external_schedules(db, tenant, day):
    return db.scalars(select(OperationsEntry.data).where(
        OperationsEntry.tenant != tenant, OperationsEntry.kind == "schedules", OperationsEntry.day == day,
    ))


def external_confirmations(db, tenant, day):
    reversals = select(ShipmentEvent.reverses_id).where(
        ShipmentEvent.kind == "undo", ShipmentEvent.day == day, ShipmentEvent.reverses_id.is_not(None),
    )
    return db.execute(select(ShipmentEvent.tenant, ShipmentEvent.actuals).where(
        ShipmentEvent.kind == "confirm", ShipmentEvent.tenant != tenant, ShipmentEvent.day == day,
        ShipmentEvent.id.not_in(reversals),
    ))


def schedule_conflict(db, tenant, day, data, resource_ids, resources):
    for other in external_schedules(db, tenant, day):
        if not resource_ids.intersection((other.get("driver_id"), other.get("vehicle_id"))):
            continue
        left, right = data["window"], other["window"]
        if not left or not right or left["start"] < right["end"] and right["start"] < left["end"]:
            return True
    aliases = {}
    for record in resources.values():
        if record.id in resource_ids and record.kind == "driver":
            aliases.setdefault(record.tenant, set()).update((record.name, record.code))
    return any(resource_ids.intersection(
        (line.get("vehicle_id"), line.get("driver_id"), *line.get("driver_resource_ids", []))
    ) or (not line.get("driver_resource_ids") and line.get("driver") in aliases.get(owner, ()))
        for owner, lines in external_confirmations(db, tenant, day) for line in lines)


class Permission(BaseModel):
    permission: Literal["view", "use", "revoked"]


def register_shared_resources(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    def resources(scope):
        return select(Master, ResourceGrant.permission).outerjoin(ResourceGrant, and_(
            ResourceGrant.tenant == scope.tenant, ResourceGrant.resource_id == Master.id,
        )).where(Master.kind.in_(RESOURCE_KINDS), or_(Master.tenant == scope.tenant,
                                                     ResourceGrant.permission.in_(("view", "use"))))

    def show(row, scope, permission, day):
        owned = row.tenant == scope.tenant
        # A cross-tenant driver is represented by a stable reference, independently of their personal details.
        name = row.name if owned or row.kind == "vehicle" else f"#{row.id}"
        return {"id": row.id, "code": row.code if owned or row.kind == "vehicle" else f"#{row.id}",
                "name": name, "kind": row.kind, "owned": owned, "active": row.active,
                "available": available(row, day), "permission": "owner" if owned else permission,
                "category": row.attributes.get("fleet_category") if row.kind == "vehicle" else None}

    def owner_resource(db, scope, resource_id, lock=False):
        query = select(Master).where(Master.id == resource_id, Master.tenant == scope.tenant,
                                     Master.kind.in_(RESOURCE_KINDS))
        row = db.scalar(query.with_for_update() if lock else query)
        if not row:
            raise HTTPException(404, "shared_resource_missing")
        return row

    @app.get("/api/shared-resources")
    def list_resources(day: date, scope: Scope, db: DB, kind: Literal["vehicle", "driver"] | None = None):
        query = resources(scope)
        if kind:
            query = query.where(Master.kind == kind)
        return [show(row, scope, permission, day.isoformat()) for row, permission in db.execute(
            query.order_by(Master.kind, Master.id)
        )]

    @app.get("/api/shared-resources/{resource_id}")
    def resource_detail(resource_id: int, day: date, scope: Scope, db: DB):
        pair = db.execute(resources(scope).where(Master.id == resource_id)).one_or_none()
        if not pair:
            raise HTTPException(404, "shared_resource_missing")
        row, permission = pair
        return show(row, scope, permission, day.isoformat())

    @app.get("/api/shared-resources/{resource_id}/permissions")
    def permissions(resource_id: int, scope: Scope, db: DB):
        owner_resource(db, scope, resource_id)
        if scope.role != "admin":
            raise HTTPException(403, "permission_denied")
        grants = db.scalars(select(ResourceGrant).where(ResourceGrant.resource_id == resource_id)
                            .order_by(ResourceGrant.tenant))
        audit = db.scalars(select(Audit).where(Audit.tenant == scope.tenant, Audit.operation == "resource_grant",
                                              Audit.target == str(resource_id)).order_by(Audit.id.desc()).limit(50))
        return {"items": [{"tenant": grant.tenant, "permission": grant.permission} for grant in grants],
                "history": [{"actor": row.actor, "at": row.at, **row.after} for row in audit]}

    @app.put("/api/shared-resources/{resource_id}/permissions/{tenant}")
    def set_permission(resource_id: int, tenant: str, body: Permission, scope: Scope, db: DB):
        if not development or scope.role != "admin":
            raise HTTPException(403, "permission_denied")
        row = owner_resource(db, scope, resource_id, lock=True)
        if tenant == scope.tenant or not db.get(Tenant, tenant):
            raise HTTPException(422, "shared_resource_invalid_tenant")
        if not row.active and body.permission != "revoked":
            raise HTTPException(422, "operations_invalid_master")
        grant = db.get(ResourceGrant, (resource_id, tenant))
        if not grant and body.permission == "revoked":
            raise HTTPException(404, "shared_resource_missing")
        before = {"tenant": tenant, "permission": grant.permission} if grant else None
        after = {"tenant": tenant, "permission": body.permission, "existing_schedules": "pending_review"
                 if body.permission != "use" and before and before["permission"] == "use" else None}
        if not grant:
            grant = ResourceGrant(resource_id=resource_id, tenant=tenant)
            db.add(grant)
        grant.permission, grant.actor, grant.updated_at = body.permission, scope.username, timestamp()
        db.add(Audit(tenant=scope.tenant, actor=scope.username, operation="resource_grant", target=str(resource_id),
                     before=before, after=after))
        db.commit()
        return after
