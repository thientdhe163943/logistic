from collections import Counter, defaultdict
from itertools import combinations, pairwise

MAX_ROUTE_LINES = 150
MAX_PATTERN_CANDIDATES = 100_000
MAX_DISPLAY_PATTERNS = 100


def route_statistics(events, minimum=2):
    visits = Counter()
    facts = defaultdict(dict)
    eligible_routes = 0
    skipped_routes = 0
    truncated = False

    def record(pattern, route_id, value):
        nonlocal truncated
        if pattern not in facts and len(facts) >= MAX_PATTERN_CANDIDATES:
            truncated = True
            return
        facts[pattern][route_id] = value

    for event in events:
        vehicles = defaultdict(list)
        for line in event.actuals:
            if line.get("vehicle_id") and not line.get("external"):
                vehicles[line["vehicle_id"]].append(line)
        for vehicle, lines in vehicles.items():
            positions = [line.get("sequence") for line in lines]
            if (len(lines) > MAX_ROUTE_LINES or any(type(pos) is not int or pos < 1 for pos in positions)
                    or set(positions) != set(range(1, len(lines) + 1))
                    or any(not line.get("owner") or not line.get("store_code") for line in lines)):
                skipped_routes += 1
                continue
            eligible_routes += 1
            ordered = sorted(lines, key=lambda line: line["sequence"])
            keys = [(line["owner"], line["store_code"]) for line in ordered]
            labels = {key: line.get("store_name") or key[1] for key, line in zip(keys, ordered)}
            driver_labels = {line.get("driver") for line in lines if isinstance(line.get("driver"), str)}
            driver = next(iter(driver_labels)) if len(driver_labels) == 1 else None
            route_id = (event.id, vehicle)
            evidence = {"event_id": event.id, "day": event.day, "vehicle_id": vehicle, "driver": driver}
            visits.update(set(keys))
            for a, b in combinations(sorted(set(keys)), 2):
                record(("pair", a, b), route_id, (evidence, labels[a], labels[b]))
            for a, b in sorted(set(pairwise(keys))):
                if a != b:
                    record(("sequence", a, b), route_id, (evidence, labels[a], labels[b]))
            if keys:
                a = keys[-1]
                record(("last_stop", a, a), route_id, (evidence, labels[a], labels[a]))
            for key, line in zip(keys, ordered):
                region = line.get("region")
                if driver and isinstance(region, str) and region.strip():
                    record(("region", (key[0], driver), (key[0], region)), route_id, (evidence, driver, region))

    patterns = []
    for (kind, a, b), records in sorted(facts.items()):
        if len(records) < minimum:
            continue
        sample = sorted(records.values(), key=lambda item: (item[0]["day"], item[0]["event_id"], item[0]["vehicle_id"]))
        reverse = len(facts.get(("sequence", b, a), {})) if kind == "sequence" else 0
        patterns.append({
            "kind": kind, "a": list(a), "b": list(b), "label_a": sample[-1][1], "label_b": sample[-1][2],
            "observations": len(records), "routes_with_a": visits[a] if kind != "region" else None,
            "reverse_observations": reverse, "evidence": [item[0] for item in sample],
        })
    return {"eligible_routes": eligible_routes, "skipped_routes": skipped_routes,
            "truncated": truncated or len(patterns) > MAX_DISPLAY_PATTERNS,
            "patterns": sorted(patterns, key=lambda row: -row["observations"])[:MAX_DISPLAY_PATTERNS]}
