from decimal import Decimal

from app.domain.billing import monthly_charges


def test_three_period_stock_includes_opening_at_each_boundary():
    rows = [(Decimal(0), Decimal(0))] * 31
    rows[0] = (Decimal(10), Decimal(8))
    rows[10] = (Decimal(5), Decimal(7))
    config = {"storage_price": "2", "inbound_price": "1.5", "outbound_price": "1.5", "fixed_fee": "0"}
    result = monthly_charges("sanko", rows, Decimal(3), config, Decimal(10))
    assert result["storage"] == 52
    assert result["handling_in"] == result["handling_out"] == 23
    assert result["subtotal"] == 108 and result["tax"] == 10 and result["total"] == 118
    assert monthly_charges("sanko", rows, Decimal(3), config, None)["total"] is None


def test_storage_modes_require_config_and_preserve_explicit_zero():
    rows = [(Decimal(10), Decimal(2))]
    config = {"storage_price": "2", "inbound_price": "0", "outbound_price": "0", "fixed_fee": "0"}
    assert monthly_charges("ace", rows, Decimal(0), config, Decimal(0))["total"] == 17
    assert monthly_charges("sanyo", rows, Decimal(0), config, Decimal(0))["storage"] is None
    assert monthly_charges("otsuka", rows, Decimal(0), {**config, "fixed_quantity": "3"}, Decimal(0))["storage"] == 6
