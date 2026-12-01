import pytest

from app.domain.delivery_window import parse_pin_constraints, resolve_pin_attributes, synchronize_delivery_windows


@pytest.mark.parametrize(("text", "expected"), [
    ("８：００〜１１：００ ２ｔ以下", {"ws": 480, "we": 660, "maxT": 2}),
    ("〜10:00", {"we": 600}),
    ("8時〜PM", {"ws": 480, "we": 1020}),
    ("10:00必着 大型不可", {"we": 600, "maxT": 8}),
    ("8:00〜", {"ws": 480}),
    ("AM", {"we": 720}),
    ("PM 4t以下不可", {"ws": 720, "minT": 4.1}),
    ("2t以下不可", {}),
])
def test_pin_constraints(text, expected):
    assert parse_pin_constraints(text) == expected


def test_master_precedence_and_coordinates_are_kept_as_a_pair():
    pin = {"description": "08:00〜10:00 2t以下", "lat": 35, "lng": 136}
    assert resolve_pin_attributes({"ws": 510, "lat": 36}, pin) == {
        "ws": 510, "we": 600, "maxT": 2, "lat": 35, "lng": 136,
    }
    assert resolve_pin_attributes({"lat": 36, "lng": 137}, pin)["lat"] == 36


def test_coordinate_fallback_order():
    district = {"lat": 34, "lng": 135}
    pin = {"lat": 35, "lng": 136}
    region = {"lat": 36, "lng": 137}
    assert resolve_pin_attributes({}, pin, district=district, representative=region) == district
    assert resolve_pin_attributes({}, pin, district={"lat": 34}, representative=region) == pin
    assert resolve_pin_attributes({}, {}, representative=region) == region
    assert resolve_pin_attributes({"lat": 34}, {}) == {}


def test_shared_windows_require_precise_coordinates_or_address_and_respect_exceptions():
    first = dict(ws=480, we=None, lat=35, lng=136, coordinate_source="store")
    second = dict(ws=None, we=600, lat=35.0001, lng=136, coordinate_source="pin")
    representative = dict(ws=650, we=None, lat=35, lng=136, coordinate_source="region")
    excluded = dict(second, address_group=("owner", "store"), we=450)
    assert synchronize_delivery_windows([first, second, representative, excluded]) == set()
    assert (first["ws"], first["we"], second["ws"], second["we"]) == (480, 600, 480, 600)
    assert representative["we"] is None and excluded["ws"] is None
    assert synchronize_delivery_windows([
        dict(first, address_key="address"), dict(representative, address_key="address")
    ]) == {0, 1}
