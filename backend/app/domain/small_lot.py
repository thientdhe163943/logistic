from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field, ValidationError, model_validator
from sqlalchemy import select

from app.db import Master, Tenant


class Policy(BaseModel):
    operator: Literal["all", "any"]
    max_cases: Decimal | None = Field(default=None, gt=0, max_digits=12)
    max_weight: Decimal | None = Field(default=None, gt=0, max_digits=12)
    max_saisu: Decimal | None = Field(default=None, gt=0, max_digits=12)
    region: str = ""
    destination: str = ""
    replace_normal_in_preview: bool = False

    @model_validator(mode="after")
    def require_threshold(self):
        if all(value is None for value in (self.max_cases, self.max_weight, self.max_saisu)):
            raise ValueError("threshold required")
        return self


class Rate(BaseModel):
    method: Literal["fixed", "per_case", "per_kg"]
    price: Decimal = Field(ge=0, max_digits=12, decimal_places=4)
    region: str = Field(min_length=1, max_length=80)
    destination: str = ""
    min_cases: Decimal = Field(default=0, ge=0, max_digits=12)
    max_cases: Decimal | None = Field(default=None, gt=0, max_digits=12)
    min_weight: Decimal = Field(default=0, ge=0, max_digits=12)
    max_weight: Decimal | None = Field(default=None, gt=0, max_digits=12)
    payer: Literal["owner", "carrier", "recipient", "company"]

    @model_validator(mode="after")
    def validate_ranges(self):
        if (self.max_cases is not None and self.min_cases >= self.max_cases
                or self.max_weight is not None and self.min_weight >= self.max_weight):
            raise ValueError("invalid range")
        return self


def number(raw):
    try:
        value = Decimal(str(raw))
        return value if value.is_finite() and 0 <= value <= 10**12 else None
    except InvalidOperation:
        return None


def load_small_lot(db, tenant):
    return list(db.scalars(select(Master).where(
        Master.tenant == tenant, Master.active, Master.kind.in_(("store", "tariff", "business-config")),
    )))


def validate_master(db, tenant, kind, values, record=None):
    code = values["code"]
    policy_config = kind == "business-config" and code.startswith("small-lot-")
    tariff_config = kind == "tariff" and code.startswith("small-lot")
    if not (policy_config or tariff_config) or not values["active"]:
        return
    try:
        config = (Policy if policy_config else Rate).model_validate(values["attributes"])
    except ValidationError as exc:
        raise HTTPException(422, "small_lot_invalid_config") from exc
    if policy_config:
        return
    if not values["owner_scope"] or not config.region.strip():
        raise HTTPException(422, "small_lot_invalid_config")
    db.scalar(select(Tenant).where(Tenant.code == tenant).with_for_update())
    rates = db.scalars(select(Master).where(
        Master.tenant == tenant, Master.kind == "tariff", Master.active, Master.code.startswith("small-lot"),
        Master.owner_scope == values["owner_scope"], Master.id != (record.id if record else 0),
    ))
    for row in rates:
        try:
            other = Rate.model_validate(row.attributes)
        except ValidationError:
            continue
        if other.region != config.region or config.destination and other.destination and config.destination != other.destination:
            continue
        if all((upper is None or other_lower < upper) and (other_upper is None or lower < other_upper)
               for lower, upper, other_lower, other_upper in (
                   (config.min_cases, config.max_cases, other.min_cases, other.max_cases),
                   (config.min_weight, config.max_weight, other.min_weight, other.max_weight),
               )):
            raise HTTPException(409, "small_lot_overlapping_tariff")


def evaluate(line, masters):
    owner = line["owner"]
    destination = line["store_code"]
    scoped = [row for row in masters if row.owner_scope == owner]
    store = next((row for row in scoped if row.kind == "store" and row.code == destination), None)
    region = (store.attributes.get("region") or store.attributes.get("area")) if store else None
    values = {"cases": number(line.get("quantity")), "weight": number(line.get("weight")),
              "saisu": number(line.get("saisu"))}
    result = {"classification": "PENDING_POLICY", "freight_status": None, "amount": None,
              "inputs": {key: str(value) if value is not None else None for key, value in values.items()},
              "region": region, "replacement": False, "missing_fields": []}
    # Business-config masters are not owner scoped, so the owner is part of the master code.
    record = next((row for row in masters if row.kind == "business-config" and row.code == f"small-lot-{owner}"), None)
    if not record:
        return result
    try:
        policy = Policy.model_validate(record.attributes)
    except ValidationError:
        return result
    result.update(policy={"id": record.id, "revision": record.revision, **policy.model_dump(mode="json")})
    if (policy.region and region and policy.region != region) or (policy.destination and policy.destination != destination):
        return {**result, "classification": "NORMAL_DELIVERY"}
    if policy.region and not region:
        return {**result, "classification": "MISSING_DATA", "missing_fields": ["region"]}
    checks = {key: None if values[key] is None else values[key] <= limit for key, limit in (
        ("cases", policy.max_cases), ("weight", policy.max_weight), ("saisu", policy.max_saisu)
    ) if limit is not None}
    decisive = False if policy.operator == "all" and False in checks.values() else (
        True if policy.operator == "any" and True in checks.values() else None
    )
    result["checks"] = checks
    result["missing_fields"] = [key for key, value in checks.items() if value is None]
    if decisive is None and result["missing_fields"]:
        return {**result, "classification": "MISSING_DATA"}
    matches = decisive if decisive is not None else all(checks.values())
    if not matches:
        return {**result, "classification": "NORMAL_DELIVERY"}
    result["classification"] = "SMALL_LOT"
    if owner == "otsuka" or line.get("vendor") or line.get("external") or (
        line.get("freight") or {}
    ).get("status") == "grouped":
        return {**result, "freight_status": "EXCLUDED_FREIGHT"}
    rates = []
    for master in scoped:
        if master.kind != "tariff" or not master.code.startswith("small-lot"):
            continue
        try:
            rate = Rate.model_validate(master.attributes)
        except ValidationError:
            continue
        if region != rate.region or (rate.destination and rate.destination != destination):
            continue
        in_range = all(value is not None and value >= low and (high is None or value < high)
                       if low or high is not None else True for value, low, high in (
                           (values["cases"], rate.min_cases, rate.max_cases),
                           (values["weight"], rate.min_weight, rate.max_weight),
                       ))
        base = {"fixed": Decimal(1), "per_case": values["cases"], "per_kg": values["weight"]}[rate.method]
        if in_range and base is not None:
            rates.append((master, rate, base))
    if len(rates) != 1:
        return {**result, "freight_status": "OVERLAPPING_TARIFF" if rates else "MISSING_TARIFF"}
    master, rate, base = rates[0]
    return {**result, "freight_status": "ESTIMATED", "replacement": policy.replace_normal_in_preview and rate.payer == "owner",
            "amount": str((rate.price * base).quantize(Decimal(1), rounding=ROUND_HALF_UP)),
            "tariff": {"id": master.id, "revision": master.revision, "method": rate.method,
                       "unit_price": str(rate.price), "multiplier": str(base), "payer": rate.payer}}
