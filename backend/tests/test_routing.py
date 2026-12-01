from types import SimpleNamespace
from pytest import approx

from app.automatic_dispatch import run_baseline
from app.domain.routing import trunk_rule, vendor_code, vendor_match


def rule(**attributes):
    return SimpleNamespace(attributes=attributes)


def vendor(code, owner):
    return SimpleNamespace(code=code, owner_scope=owner)


def test_trunk_name_then_city_then_prefecture_with_last_rule_winning():
    rules = [
        rule(area="愛知", city="犬山市", trunk="CITY"),
        rule(name="中央 店", trunk="old"),
        rule(name="中央 店", owner="sanko", trunk="new"),
        rule(area="愛知", trunk="PREF"),
    ]
    assert trunk_rule(rules, "sanko", ["株式会社 中央店"], "愛知", "犬山市", False) == "new"
    assert trunk_rule(rules, "otsuka", ["中央店"], "愛知", "犬山市", False) == "old"
    assert trunk_rule(rules, "sanko", ["Other"], "愛知", "犬山市犬山", False) == "CITY"
    assert trunk_rule(rules, "sanko", ["Other"], "愛知", "別市", False) == "PREF"
    assert trunk_rule(rules, "otsuka", ["Other"], "愛知", "犬山市", True) is None
    rules.append(rule(name="中央", trunk="自社便"))
    assert trunk_rule(rules, "sanko", ["中央店"], "愛知", "犬山市", False) == "自社便"


def test_vendor_exact_unique_suffix_and_owner_isolation():
    prefixed = vendor("052313", "otsuka")
    other = vendor("772313", "ace")
    assert vendor_code("００２３１３.０") == "2313"
    assert vendor_match([prefixed, other], "otsuka", "002313") is prefixed
    assert vendor_match([prefixed, other, vendor("772313", "otsuka")], "otsuka", "2313") is None
    exact = vendor("002313", "otsuka")
    assert vendor_match([prefixed, exact], "otsuka", "2313") is exact


def test_baseline_routes_far_stops_but_respects_owner_and_fixed_driver():
    masters = {}

    def add(kind, code, identity, owner="", **attributes):
        masters[kind, owner, code] = SimpleNamespace(
            kind=kind, code=code, name=code, id=identity, owner_scope=owner, attributes=attributes,
        )

    add("business-config", "dispatch", 1, depotLat=35, depotLng=136, start="07:00", end="22:00",
        speed=60, road=1, svcBase=0, svcPer=0, rangeKm=100, farTrunk="Far")
    add("vehicle", "V", 2, cap_saisu=100, cap_kg=1000, tons=2, driver="Driver")
    add("owner", "otsuka", 3, trunkByVendor="○")
    add("store", "FAR", 4, "sanko", lat=36, lng=136)
    add("store", "FIXED", 5, "sanko", lat=36, lng=136, fixed_driver="Driver")
    add("store", "EXCEPTION", 6, "otsuka", lat=36, lng=136)
    add("store", "VENDOR", 7, "otsuka", lat=35.1, lng=136)
    add("vendor", "052313", 8, "otsuka", assign="Carrier", charge="○")
    rows = [
        {"key": code, "store_code": code, "store_name": code, "owner": owner, "saisu": 1, "weight": 1,
         "vendor": "002313" if code == "VENDOR" else ""}
        for code, owner in (("FAR", "sanko"), ("FIXED", "sanko"), ("EXCEPTION", "otsuka"), ("VENDOR", "otsuka"))
    ]
    result = run_baseline(rows, masters, {})
    external = {row["key"]: row for row in result["external_assignments"]}
    assert external["FAR"]["kind"] == "long_distance" and external["FAR"]["distance_km"] > 100
    assert external["VENDOR"] == {"key": "VENDOR", "kind": "vendor", "target": "Carrier", "charge": True}
    assert set(external) == {"FAR", "VENDOR"}
    assert any(stop["kind"] == "fixed" and stop["key"] == "FIXED" for stop in result["routes"][0]["stops"])
    assert {point["key"] for point in result["points"]} == {"FIXED", "EXCEPTION"}
def test_vehicle_capacity_precedence():
    from app.automatic_dispatch import resolve_capacity

    vehicle_type = {"cap_saisu": 500, "cap_kanzan": 400, "cap_kg": 2900}
    vehicle = {"cap_kanzan": 70, "cap_saisu": 200, "cap_kg": 2500}
    resolved = resolve_capacity(vehicle, vehicle_type, "4t")
    assert (resolved.cap_saisu, resolved.cap_kg, resolved.tons) == approx((120.4, 2500, 4))
    assert resolve_capacity({"cap_saisu": 200}, vehicle_type, "4t").cap_saisu == 200
    assert resolve_capacity({}, vehicle_type, "4t").cap_saisu == 500
    assert resolve_capacity({}, {"cap_kanzan": 400}, "4t").cap_saisu == 688
    assert resolve_capacity({}, {"cap_kanzan": 400}, "4t").cap_kg == 4000
