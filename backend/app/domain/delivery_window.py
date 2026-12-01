import re
import unicodedata
from app.domain.routing import road_distance


_TIME = r"([01]?\d|2[0-3])(?::([0-5]\d)|時(?:([0-5]?\d)分)?)"
_RANGE = re.compile(r"(?<!\d)(?:" + _TIME + r")?\s*[~〜～]\s*(?:" + _TIME + r"|(PM)\b)?", re.I)


def resolve_pin_attributes(store, pin, *, district=None, representative=None, provenance=False):
    """Resolve window fields and pick the first complete, valid coordinate pair."""
    result = dict(store)
    description = pin.get("description")
    if isinstance(description, str):
        for field, value in parse_pin_constraints(description).items():
            if result.get(field) in (None, ""):
                result[field] = value
    result.pop("lat", None)
    result.pop("lng", None)
    for source, candidate in zip(("store", "district", "pin", "region"), (store, district, pin, representative)):
        if candidate and all(
            isinstance(candidate.get(field), (int, float)) and not isinstance(candidate[field], bool)
            and abs(candidate[field]) <= bound for field, bound in (("lat", 90), ("lng", 180))
        ):
            result.update(lat=candidate["lat"], lng=candidate["lng"])
            if provenance:
                result["coordinate_source"] = source
            break
    return result


def synchronize_delivery_windows(stops):
    """Intersect windows within address/proximity groups; report impossible groups."""
    parents = list(range(len(stops)))

    def root(index):
        while parents[index] != index:
            parents[index] = parents[parents[index]]
            index = parents[index]
        return index

    for i, left in enumerate(stops):
        for j in range(i):
            right = stops[j]
            if left.get("address_group") != right.get("address_group"):
                continue
            same_address = bool(left.get("address_key") and left["address_key"] == right.get("address_key"))
            precise = left.get("coordinate_source") in ("store", "pin") and right.get("coordinate_source") in ("store", "pin")
            if same_address or (precise and road_distance(left["lat"], left["lng"], right["lat"], right["lng"], 1) <= 0.02):
                parents[root(i)] = root(j)

    groups = {}
    for index in range(len(stops)):
        groups.setdefault(root(index), []).append(index)
    conflicts = set()
    for group in groups.values():
        start = max((stops[i]["ws"] for i in group if stops[i]["ws"] is not None), default=None)
        end = min((stops[i]["we"] for i in group if stops[i]["we"] is not None), default=None)
        if start is not None and end is not None and start > end:
            conflicts.update(group)
            for index in group:
                stops[index].pop("physical_group", None)
            continue
        for index in group:
            stops[index].update(ws=start, we=end)
            if len(group) > 1 and not stops[index].get("separate_delivery"):
                stops[index]["delivery_group"] = group[0]
    return conflicts


def parse_pin_constraints(description):
    text = unicodedata.normalize("NFKC", description or "")
    limits = {}

    def minutes(hour, colon_minute, japanese_minute):
        return int(hour) * 60 + int(colon_minute or japanese_minute or 0)

    for match in _RANGE.finditer(text):
        start, end = match.group(1, 2, 3), match.group(4, 5, 6)
        if not start[0] and not end[0] and not match[7]:
            continue
        if start[0]:
            limits["ws"] = minutes(*start)
        if end[0]:
            limits["we"] = minutes(*end)
        elif match[7]:
            limits["we"] = 17 * 60
        break
    else:
        latest = re.search(r"(?<!\d)" + _TIME + r"\s*必着", text)
        if latest:
            limits["we"] = minutes(*latest.groups())
        elif re.search(r"\bAM\b", text, re.I):
            limits["we"] = 720
        elif re.search(r"\bPM\b", text, re.I):
            limits["ws"] = 720

    if re.search(r"(?<![\d.])2\s*t\s*以下(?!不可)", text, re.I):
        limits["maxT"] = 2
    elif "大型不可" in text:
        limits["maxT"] = 8
    if re.search(r"(?<![\d.])4\s*t\s*以下不可", text, re.I):
        limits["minT"] = 4.1
    return limits
