from types import SimpleNamespace

from app.domain.small_lot import evaluate


def test_explicit_logic_missing_values_and_vendor_exclusion():
    shipment = {"owner": "ace", "store_code": "001", "quantity": "3", "weight": None}
    policy = SimpleNamespace(kind="business-config", code="small-lot-ace", owner_scope="", id=1, revision=2,
                             attributes={"operator": "all", "max_cases": "3", "max_weight": "30"})
    assert evaluate(shipment, [policy])["classification"] == "MISSING_DATA"
    policy.attributes["operator"] = "any"
    assert evaluate(shipment, [policy])["classification"] == "SMALL_LOT"
    assert evaluate(shipment, [policy])["freight_status"] == "MISSING_TARIFF"
    excluded = evaluate({**shipment, "vendor": "external"}, [policy])
    assert excluded["freight_status"] == "EXCLUDED_FREIGHT" and excluded["amount"] is None
    assert evaluate({**shipment, "owner": "sanko"}, [policy])["classification"] == "PENDING_POLICY"
