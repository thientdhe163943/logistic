from types import SimpleNamespace

from app.domain.route_learning import route_statistics
from app.presentation.learning import all_recommendations


def route(identity, codes, *, omit_sequence=False):
    return SimpleNamespace(id=identity, day=f"2050-01-{identity:02d}", actuals=[
        {"vehicle_id": 1, "owner": "sanko", "store_code": code, "store_name": code,
         "sequence": None if omit_sequence else index, "driver": "Driver", "region": "Aichi"}
        for index, code in enumerate(codes, 1)
    ])


def test_pair_dedup_directed_transitions_and_missing_routes():
    events = [route(1, "AAB"), route(2, "AB"), route(3, "BA"), route(4, "AB", omit_sequence=True)]
    stats = route_statistics(events)
    assert stats["eligible_routes"] == 3 and stats["skipped_routes"] == 1
    patterns = {row["kind"]: row for row in stats["patterns"]}
    assert patterns["pair"]["observations"] == patterns["pair"]["routes_with_a"] == 3
    assert patterns["sequence"]["observations"] == 2 and patterns["sequence"]["reverse_observations"] == 1
    assert patterns["last_stop"]["label_a"] == "B"
    assert patterns["region"]["label_b"] == "Aichi"
    kinds = {row.get("kind") for row in all_recommendations(events, stats)}
    assert "pair" in kinds and "sequence" not in kinds


def test_two_consistent_routes_generate_pair_and_sequence():
    items = all_recommendations([route(1, "AB"), route(2, "AB")])
    assert {row.get("kind") for row in items} == {None, "pair", "sequence"}
