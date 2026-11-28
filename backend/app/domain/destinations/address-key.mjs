const KANJI_DIGITS = "〇一二三四五六七八九";

function kanjiNumber(value) {
  if (value.includes("十")) {
    const [tens, ones] = value.split("十");
    return (tens ? KANJI_DIGITS.indexOf(tens) : 1) * 10
      + (ones ? KANJI_DIGITS.indexOf(ones) : 0);
  }
  return Number([...value].map(digit => KANJI_DIGITS.indexOf(digit)).join(""));
}

/**
 * Produce the prototype-compatible lookup key for a Japanese address.
 * Keep the original address on the shipment. Equal keys do not authorize merging stops.
 */
export function addressKey(address, municipality) {
  let normalized = String(address || "").normalize("NFKC")
    .replace(/\s/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/^取込の住所:/, "");
  if (!normalized || normalized.startsWith("位置:")) return "";

  normalized = normalized.replace(/^(東京都|北海道|(?:京都|大阪)府|.{2,3}県)/, "");
  const city = String(municipality || "").normalize("NFKC")
    .replace(/\s/g, "")
    .replace(/^.+?郡/, "");
  if (!city) return "";
  const cityIndex = normalized.indexOf(city);
  if (cityIndex < 0) return "";

  const locality = normalized.slice(cityIndex + city.length)
    .replace(/([〇一二三四五六七八九十]+)(?=丁目|番地?|号)/g, value => String(kanjiNumber(value)))
    .replace(/[ー－‐−―~〜]/g, "-")
    .replace(/丁目|番地の|番地|番|号/g, "-")
    .replace(/大字|字|町/g, "")
    .replace(/の(?=\d)/g, "-");
  const match = locality.match(/^(\D*?)(\d+(?:-\d+)?)/);
  return match?.[1] ? `${city}|${match[1]}${match[2]}` : "";
}
