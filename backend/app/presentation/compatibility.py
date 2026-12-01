from typing import Annotated

from fastapi import Depends
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.infrastructure.db import Master, Membership


class LoadItem(BaseModel):
    tenant: str = Field(min_length=1, max_length=40)
    owner: str = Field(min_length=1, max_length=80)
    category: str = Field(min_length=1, max_length=80)
    temperature: str = Field(min_length=1, max_length=80)
    hygiene: str = Field(min_length=1, max_length=80)


class CompatibilityRequest(BaseModel):
    items: list[LoadItem] = Field(min_length=2, max_length=2)
    vehicle_id: int = Field(gt=0)


def register_compatibility(app, database, tenant_access):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    @app.post("/api/loading/compatibility/validate")
    def validate(body: CompatibilityRequest, scope: Scope, db: DB):
        if any(item.tenant != scope.tenant for item in body.items):
            return {"status": "PENDING_APPROVAL", "reasons": ["cross_tenant_policy_pending"]}
        vehicle = db.scalar(select(Master).where(
            Master.tenant == scope.tenant, Master.kind == "vehicle", Master.active, Master.id == body.vehicle_id,
        ))
        if not vehicle:
            return {"status": "MISSING_DATA", "reasons": ["vehicle_configuration_missing"]}
        attributes = vehicle.attributes
        for key, required in (("temperature_zones", {item.temperature for item in body.items}),
                              ("hygiene_capabilities", {item.hygiene for item in body.items})):
            supplied = attributes.get(key)
            if not isinstance(supplied, list) or not all(isinstance(value, str) for value in supplied):
                return {"status": "MISSING_DATA", "reasons": [key]}
            if not required.issubset(supplied):
                return {"status": "INELIGIBLE", "reasons": [key]}
        signatures = sorted((item.owner, item.category, item.temperature, item.hygiene) for item in body.items)
        matching = []
        for rule in db.scalars(select(Master).where(
            Master.tenant == scope.tenant, Master.kind == "loading-compatibility", Master.active,
        )):
            try:
                configured = CompatibilityRequest.model_validate({
                    "items": rule.attributes.get("items"), "vehicle_id": body.vehicle_id,
                })
            except ValueError:
                continue
            if any(item.tenant != scope.tenant for item in configured.items):
                continue
            if signatures == sorted((item.owner, item.category, item.temperature, item.hygiene)
                                    for item in configured.items):
                matching.append(rule)
        if len(matching) != 1:
            return {"status": "PENDING_APPROVAL", "reasons": [
                "compatibility_rule_conflict" if matching else "compatibility_rule_missing",
            ]}
        rule = matching[0]
        result = {"rule_id": rule.id, "revision": rule.revision}
        if rule.attributes.get("allow") is False:
            return {**result, "status": "INELIGIBLE", "reasons": ["compatibility_rule_denies"]}
        return {**result, "status": "PENDING_APPROVAL", "reasons": ["customer_approval_required"]}
