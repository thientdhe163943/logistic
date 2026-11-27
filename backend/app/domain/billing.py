from decimal import Decimal, ROUND_FLOOR, ROUND_HALF_UP

from app.domain.freight import amount

MODES = {"sanko": "three_period", "sanyo": "month_end_pallet", "ace": "month_end_case", "otsuka": "fixed"}


def monthly_charges(owner, rows, opening, config, freight):
    mode = MODES.get(owner)
    stock = opening
    three = Decimal(0)
    inbound, outbound = Decimal(0), Decimal(0)
    for day, (received, shipped) in enumerate(rows, start=1):
        if day in (1, 11, 21):
            three += stock
        three += received
        stock += received - shipped
        inbound += received
        outbound += shipped
    quantity = {
        "three_period": three, "month_end_case": stock,
        "month_end_pallet": amount(config.get("month_end_pallets")), "fixed": amount(config.get("fixed_quantity")),
    }.get(mode)

    def fee(quantity, key):
        rate = amount(config.get(key))
        if quantity is None or quantity < 0 or rate is None:
            return None
        return (quantity * rate).quantize(Decimal(1), rounding=ROUND_HALF_UP)

    parts = {
        "storage": fee(quantity, "storage_price"),
        "handling_in": fee(inbound if owner != "sanyo" else amount(config.get("monthly_inbound_cases")), "inbound_price"),
        "handling_out": fee(outbound, "outbound_price"),
        "fixed": amount(config.get("fixed_fee")),
    }
    if freight is None or any(value is None for value in parts.values()):
        return {**parts, "subtotal": None, "tax": None, "total": None}
    subtotal = sum(parts.values()) + freight
    tax = (subtotal * Decimal("0.10")).quantize(Decimal(1), rounding=ROUND_FLOOR)
    return {**parts, "subtotal": subtotal, "tax": tax, "total": subtotal + tax}
