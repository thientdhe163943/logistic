import re
import unicodedata
from math import asin, cos, radians, sin, sqrt


def clean(value):
    return str(value or "").strip()


def normalized_name(value):
    return re.sub(r"[\s㈱()\u2063]|株式会社", "", unicodedata.normalize("NFKC", clean(value)))


def vendor_code(value):
    value = unicodedata.normalize("NFKC", clean(value))
    if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", value):
        whole, _, fraction = value.partition(".")
        integer = whole.lstrip("0") or "0"
        fraction = fraction.rstrip("0")
        return f"{integer}.{fraction}" if fraction else integer
    return value


def vendor_match(records, owner, raw):
    code = vendor_code(raw)
    candidates = [r for r in records if r.owner_scope == owner]
    exact = [r for r in candidates if vendor_code(r.code) == code]
    if exact:
        return exact[0] if len(exact) == 1 else None
    if not code.isascii() or not code.isdecimal():
        return None
    suffix = [r for r in candidates if (candidate := vendor_code(r.code)).isascii()
              and candidate.isdecimal() and len(candidate) > len(code) and candidate.endswith(code)]
    return suffix[0] if len(suffix) == 1 else None


def trunk_rule(rules, owner, names, area, city, name_only):
    candidates = []
    normalized = [normalized_name(name) for name in names]
    def without_county(value):
        return re.sub(r"^.+?郡", "", value)

    for record in rules:
        rule = record.attributes
        target, prefecture, town = map(clean, (rule.get("trunk"), rule.get("area"), rule.get("city")))
        if not target or clean(rule.get("owner")) not in ("", owner):
            continue
        name = clean(rule.get("name"))
        terms = list(filter(None, map(normalized_name, re.split(r"[\s、,]+", name))))
        if name:
            if terms and (not prefecture or prefecture == area) and any(all(term in item for term in terms) for item in normalized):
                candidates.append((3, target))
        elif not name_only and prefecture == area:
            if not town:
                candidates.append((1, target))
            elif city.startswith(town) or without_county(city).startswith(without_county(town)):
                candidates.append((2, target))
    return max(enumerate(candidates), key=lambda item: (item[1][0], item[0]))[1][1] if candidates else None


def road_distance(lat1, lng1, lat2, lng2, factor):
    delta_lat, delta_lng = radians(lat2 - lat1), radians(lng2 - lng1)
    term = sin(delta_lat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(delta_lng / 2) ** 2
    return 12742 * asin(min(1, sqrt(term))) * factor
