from decimal import Decimal
from types import SimpleNamespace

import pytest

from app.domain.freight import freight_preview, weight_tariff
from app.presentation.shipments import price_shipment_lines


def test_sanko_regional_quantity_and_missing_rate():
    line = {"owner": "sanko", "quantity": "3"}
    assert freight_preview(line, {"area": "Aichi"}, {})["amount"] is None
    rates = {"region_prices": {"Aichi": "10.125"}}
    assert Decimal(freight_preview(line, {"area": "Aichi"}, rates)["amount"]) == Decimal("30.375")
    assert freight_preview(line, {"area": "Mie"}, rates)["status"] == "missing_tariff"


def test_sanyo_uses_kanzan_instead_of_case_count():
    line = {"owner": "sanyo", "quantity": "999", "kanzan": "2.25"}
    tariff = {"kanzan_price": "3.20"}
    assert Decimal(freight_preview(line, {}, tariff)["amount"]) == Decimal("7.20")
    assert freight_preview({**line, "kanzan": None}, {}, tariff)["status"] == "missing_quantity"
    assert freight_preview({**line, "owner": "otsuka"}, {}, tariff)["status"] == "policy_pending"


@pytest.mark.parametrize(("unit", "rank"), [
    ("0.489", "D"), ("0.49", "B"), ("0.629", "B"), ("0.63", "A"), ("1.459", "A"), ("1.46", "C"),
])
def test_ace_inclusive_boundaries(unit, rank):
    prices = {"rank_prices": {rank: {"Aichi": "11.9"}}}
    result = freight_preview({"owner": "ace", "quantity": "3", "product_saisu": unit}, {"area": "Aichi"}, prices)
    assert result["rank"] == rank
    assert Decimal(result["amount"]) == Decimal("35.7")


@pytest.mark.parametrize(("weight", "baseline", "alternative"), [
    (1000, "110", "100"), (12000, "1100", "1000"), (13000, "1210", "1110"), (24000, "2200", "2100"),
])
def test_otsuka_weight_policies(weight, baseline, alternative):
    tariff = {"bands": [
        {"min_kg": "0.001", "max_kg": 1000, "min_km": 1, "max_km": 100, "yen": 100},
        {"min_kg": "1000.001", "max_kg": 12000, "min_km": 1, "max_km": 100, "yen": 1000},
    ]}
    assert weight_tariff(tariff, weight, 100)["amount"] == baseline
    assert weight_tariff(tariff, weight, 100, policy="excess_only_preview")["amount"] == alternative
    assert weight_tariff(tariff, weight, 101)["status"] == "missing_tariff"


def test_otsuka_group_charges_once_and_mixed_vendor_flags_stay_pending():
    def record(kind, code, **attributes):
        return SimpleNamespace(kind=kind, code=code, owner_scope="otsuka", attributes=attributes, id=1, revision=2)

    masters = {
        ("store", "otsuka", "S"): record("store", "S", distance_km=100),
        ("tariff", "otsuka", "freight"): record("tariff", "freight", bands=[
            {"min_kg": 1, "max_kg": 12000, "min_km": 1, "max_km": 100, "yen": 1000},
        ]),
        ("vendor", "otsuka", "01"): record("vendor", "01", charge="○"),
        ("vendor", "otsuka", "02"): record("vendor", "02", charge="×"),
    }
    line = {"owner": "otsuka", "store_code": "S", "store_name": "S", "weight": "5000"}
    lines = [{"key": str(index), **line, "external": None} for index in range(2)]
    price_shipment_lines(lines, masters)
    assert [row["freight"]["amount"] for row in lines] == ["1100", "0"]
    assert lines[1]["freight"]["group_charged_on"] == "0"
    for index, row in enumerate(lines, start=1):
        row.update(external={"kind": "vendor"}, vendor=f"0{index}")
    price_shipment_lines(lines, masters)
    assert [row["freight"]["status"] for row in lines] == ["policy_pending", "policy_pending"]
    assert all(row["freight"]["amount"] is None for row in lines)
