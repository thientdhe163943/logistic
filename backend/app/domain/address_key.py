import re
import unicodedata

DIGITS = "〇一二三四五六七八九"
PREFECTURE = r"^(北海道|東京都|大阪府|京都府|.{2,3}?県)"


def municipality_from_address(address):
    normalized = re.sub(r"\s", "", unicodedata.normalize("NFKC", address or ""))
    value = re.sub(PREFECTURE, "", normalized)
    for pattern in (r"^(.+?郡.+?[町村])(?![町村])", r"^(.+?市.+?区)(?!区)", r"^(.+?[市区町村])(?![市区町村])"):
        if match := re.match(pattern, value):
            return match[1]
    return ""


def kanji_number(value):
    if "十" in value:
        tens, ones, *_ = value.split("十")
        return (DIGITS.find(tens) if tens else 1) * 10 + (DIGITS.find(ones) if ones else 0)
    return int("".join(str(DIGITS.index(char)) for char in value))


def address_key(address, municipality, *, full_number=False):
    """Port of the prototype lookup key. The key never authorizes merging stops."""
    normalized = re.sub(r"\s", "", unicodedata.normalize("NFKC", address or ""))
    normalized = re.sub(r"\([^)]*\)", "", normalized).removeprefix("取込の住所:")
    if not normalized or normalized.startswith("位置:"):
        return ""
    normalized = re.sub(r"^(東京都|北海道|(?:京都|大阪)府|.{2,3}県)", "", normalized)
    city = re.sub(r"^.+?郡", "", re.sub(r"\s", "", unicodedata.normalize("NFKC", municipality or "")))
    if not city or city not in normalized:
        return ""
    locality = normalized.split(city, 1)[1]
    locality = re.sub(r"([〇一二三四五六七八九十]+)(?=丁目|番地?|号)",
                      lambda match: str(kanji_number(match[1])), locality)
    locality = re.sub(r"[ー－‐−―~〜]|丁目|番地の|番地|番|号", "-", locality)
    locality = re.sub(r"大字|字|町", "", locality)
    locality = re.sub(r"の(?=[0-9])", "-", locality)
    pattern = r"^([^0-9]*?)([0-9]+(?:-[0-9]+)*)" if full_number else r"^([^0-9]*?)([0-9]+(?:-[0-9]+)?)"
    match = re.match(pattern, locality)
    return f"{city}|{match[1]}{match[2]}" if match and match[1] else ""
