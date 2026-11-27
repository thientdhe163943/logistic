from decimal import Decimal

from app.domain.owner_import import number

KANZAN_SAISU = Decimal("1.72")
SAISU_DIVISOR = Decimal("27800000")


def positive(value):
    try:
        result = number(value)
        return result if result > 0 else None
    except ValueError:
        return None


def dimension_saisu(dimensions, divisor):
    if not isinstance(dimensions, list) or len(dimensions) != 3:
        return None
    length, width, height = map(positive, dimensions)
    return length * width * height / divisor if length and width and height else None


def shipment_units(row, product, owner):
    """Compute agreed units and leave disputed imported/master precedence unresolved."""
    quantity = Decimal(row["quantity"])
    divisor = positive(owner.get("saisu_divisor")) or SAISU_DIVISOR
    source = dimension_saisu(row["dimensions_raw"], divisor)
    unit_weight = positive(product.get("unit_weight"))
    estimate = positive(owner.get("saisu_per_kg"))
    master = positive(product.get("saisu"))
    if master is None:
        master = dimension_saisu(product.get("dimensions_mm"), divisor)
    if master is None and (product_kanzan := positive(product.get("kanzan"))) is not None:
        master = product_kanzan * KANZAN_SAISU
    if master is None and unit_weight and estimate:
        master = unit_weight * estimate
    if master is None:
        master = positive(owner.get("default_saisu"))
    warnings = []
    if row["kanzan"] is not None:
        kanzan = Decimal(row["kanzan"])
        saisu = kanzan * KANZAN_SAISU
    elif source is not None and master is not None and source != master:
        saisu = kanzan = None
        warnings.append("saisu_precedence_pending")
    elif source is not None or master is not None:
        saisu = quantity * (source if source is not None else master)
        kanzan = saisu / KANZAN_SAISU
    else:
        saisu = kanzan = None
        warnings.append("saisu_unavailable")
    weight = Decimal(row["weight"]) if row["weight"] is not None else None
    if weight is None and unit_weight is not None:
        weight = quantity * unit_weight
    if weight is None and saisu is not None and (factor := positive(owner.get("kg_per_saisu"))):
        weight = saisu * factor
    return {"saisu": str(saisu) if saisu is not None else None,
            "computed_kanzan": str(kanzan) if kanzan is not None else None,
            "computed_weight": str(weight) if weight is not None else None}, warnings
