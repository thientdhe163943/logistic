from pydantic import ValidationError

from app.domain.small_lot import Policy, Rate


class SmallLotValidationError(ValueError):
    def __init__(self, status_code, detail):
        super().__init__(detail)
        self.status_code = status_code


def validate_master(rate_candidates, tenant, kind, values, record=None):
    code = values["code"]
    policy_config = kind == "business-config" and code.startswith("small-lot-")
    tariff_config = kind == "tariff" and code.startswith("small-lot")
    if not (policy_config or tariff_config) or not values["active"]:
        return
    try:
        config = (Policy if policy_config else Rate).model_validate(values["attributes"])
    except ValidationError as exc:
        raise SmallLotValidationError(422, "small_lot_invalid_config") from exc
    if policy_config:
        return
    if not values["owner_scope"] or not config.region.strip():
        raise SmallLotValidationError(422, "small_lot_invalid_config")
    rates = rate_candidates(tenant, values, record)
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
            raise SmallLotValidationError(409, "small_lot_overlapping_tariff")
