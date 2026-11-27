from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

ACE_RANKS = tuple((Decimal(value), rank) for value, rank in (
    ("0", "D"), ("0.49", "B"), ("0.63", "A"), ("1.46", "C"),
))


def amount(value):
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        return None
    return number if number.is_finite() and 0 <= number <= Decimal("1000000000000") else None


def freight_preview(line, store, tariff):
    owner = line["owner"]
    if owner not in {"sanko", "sanyo", "ace"}:
        return {"status": "policy_pending", "amount": None}
    if not tariff:
        return {"status": "missing_tariff", "amount": None}
    if owner == "sanko":
        region = store.get("area")
        prices = tariff.get("region_prices")
        rate = amount(prices.get(region)) if isinstance(region, str) and isinstance(prices, dict) else None
        quantity = amount(line.get("quantity"))
        basis = "regional_case"
    elif owner == "sanyo":
        rate = amount(tariff.get("kanzan_price"))
        quantity = amount(line.get("kanzan"))
        basis = "kanzan"
    else:
        quantity = amount(line.get("quantity"))
        unit = amount(line.get("product_saisu"))
        if unit is None or unit == 0:
            return {"status": "missing_quantity", "amount": None}
        rank = next(rank for minimum, rank in reversed(ACE_RANKS) if unit >= minimum)
        prices = tariff.get("rank_prices")
        rates = prices.get(rank) if isinstance(prices, dict) else None
        region = store.get("area")
        rate = amount(rates.get(region)) if isinstance(rates, dict) and isinstance(region, str) else None
        basis = "ace_rank"
    if rate is None:
        return {"status": "missing_tariff", "amount": None}
    if quantity is None:
        return {"status": "missing_quantity", "amount": None}
    result = {"status": "estimated", "basis": basis, "rate": str(rate),
              "quantity": str(quantity), "amount": str(rate * quantity)}
    if owner == "ace":
        result.update(rank=rank, saisu_per_case=str(unit))
    return result


def weight_tariff(tariff, weight, distance, *, policy="prototype_all_base"):
    if policy not in {"prototype_all_base", "excess_only_preview"}:
        return {"status": "policy_pending", "amount": None}
    weight, distance = amount(weight), amount(distance)
    if not weight or not distance:
        return {"status": "missing_quantity", "amount": None}

    def lookup(kg):
        matches = []
        for band in tariff.get("bands", []) if isinstance(tariff.get("bands"), list) else []:
            if not isinstance(band, dict):
                continue
            limits = [amount(band.get(k)) for k in ("min_kg", "max_kg", "min_km", "max_km")]
            if None not in limits and limits[0] <= kg <= limits[1] and limits[2] <= distance <= limits[3]:
                matches.append(amount(band.get("yen")))
        return matches[0] if len(matches) == 1 else None

    split = Decimal("12000")
    chunks, remainder = divmod(weight, split) if weight > split else (0, weight)
    chunk = lookup(split) if chunks else Decimal(0)
    tail = lookup(remainder) if remainder else Decimal(0)
    if chunk is None or tail is None:
        return {"status": "missing_tariff", "amount": None}
    base = chunk * chunks + tail
    multiplier = Decimal("1.1")
    if policy == "prototype_all_base":
        calculated = base * multiplier
    else:
        # Keep the first 12 tonnes at base price and apply the factor above that threshold.
        calculated = base if weight <= split else chunk + (base - chunk) * multiplier
    return {"status": "estimated", "basis": "weight_distance", "policy": policy,
            "group_weight": str(weight), "distance_km": str(distance), "base": str(base),
            "amount": str(calculated.quantize(Decimal(1), rounding=ROUND_HALF_UP))}
