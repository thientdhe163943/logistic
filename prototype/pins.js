/* ===== 納品先マップ（Googleマイマップ）のピンと届先の結びつけ ===== */
const Pins = (() => {
  const ALIAS = [
    [/国分グループ本社/g, ""], [/国分中部/g, "国分"], [/日本アクセス/g, "アクセス"], [/加藤産業/g, "加藤"],
    [/三井物産流通グループ|三井RG/g, "三井"], [/旭食品/g, "旭食"], [/伊藤忠食品/g, "伊藤忠"], [/三菱食品/g, "三菱"],
    [/711|セブンイレブン|セブン-イレブン/g, "SEJ"], [/第一/g, "第1"], [/第二/g, "第2"], [/第三/g, "第3"], [/昭和冷蔵/g, "昭和"], [/山崎製パン/g, "山パン"], [/九九/g, "99"],
    [/ミニストップ/g, "MS"], [/トーカンユニー/g, "トーカンユニー"], [/ドライ物流/g, "ドライ"], [/中部支社|名古屋支社|名古屋支店|支店|本社|工場内卸/g, ""],
    [/物流センター|配送センター|センター|センタ|物流|営業所|DDC|DC$/g, ""], [/株式会社|有限会社|\(株\)|\(有\)|様$/g, ""]
  ];
  const COMP = ["加藤", "三井", "アクセス", "国分", "伊藤忠", "旭食", "三菱", "トーカン", "昭和", "大木", "スズケン", "アルフレッサ", "イズミック", "PALTAC", "サントリー", "グリコ", "ヤマエ", "中北", "全日本食品", "全日食", "SEJ", "ローソン", "アスクル", "スギ", "カネスエ", "カネタアマノ", "オークワ", "ヤマナカ", "バロー", "ユニー", "ドミー", "トヨタ生協", "PSビバレッジ", "FVジャパン", "ネオス", "タケショウ", "アイ・エス・エー", "日本酒類販売", "中部食糧", "大光", "センコー"];
  function norm(s) {
    let x = String(s || "").normalize("NFKC").replace(/[\s　・,、．.「」\-－]/g, "");
    ALIAS.forEach(([re, to]) => x = x.replace(re, to));
    return x.replace(/[()]/g, "").toUpperCase();
  }
  const comps = n => COMP.filter(c => n.includes(c.normalize("NFKC").toUpperCase()));
  const core = n => { let x = n; COMP.forEach(c => x = x.split(c.normalize("NFKC").toUpperCase()).join("")); return x; };
  const grams = s => { const g = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); g.set(k, (g.get(k) || 0) + 1); } return g; };
  function dice(a, b) { if (!a || !b) return 0; if (a === b) return 1; const A = grams(a), B = grams(b); let n = 0, ta = 0, tb = 0;
    A.forEach(v => ta += v); B.forEach(v => tb += v); A.forEach((v, k) => { if (B.has(k)) n += Math.min(v, B.get(k)); }); return ta + tb ? 2 * n / (ta + tb) : 0; }
  /* 説明欄から時間と注意事項を読む */
  function hm(h, m) { return +h * 60 + (m ? +m : 0); }
  function parseDesc(desc) {
    const s = String(desc || "").normalize("NFKC").replace(/\s+/g, " ").trim();
    let ws = null, we = null;
    const T = "(\\d{1,2})[:時](\\d{1,2})?";
    let m = s.match(new RegExp(T + "\\s*[~〜～]\\s*" + T));
    if (m) { ws = hm(m[1], m[2]); we = hm(m[3], m[4]); }
    else if ((m = s.match(new RegExp("^[~〜～]\\s*" + T)))) { we = hm(m[1], m[2]); }
    else if ((m = s.match(new RegExp(T + "\\s*[~〜～]\\s*PM", "i")))) { ws = hm(m[1], m[2]); we = 17 * 60; }
    else if ((m = s.match(new RegExp(T + "\\s*必着")))) { we = hm(m[1], m[2]); }
    else if ((m = s.match(new RegExp(T + "\\s*[~〜～]")))) { ws = hm(m[1], m[2]); }
    else if ((m = s.match(new RegExp("^" + T + "\\s*\\(")))) { ws = we = hm(m[1], m[2]); }
    else if (/^AM/i.test(s)) { we = 12 * 60; }
    else if (/^PM/i.test(s)) { ws = 12 * 60; }
    if (ws != null && we != null && we < ws) we = null;
    let maxT = null, minT = null;
    if (/大型不可/.test(s)) maxT = 8;
    if ((m = s.match(/(\d+)\s*[tｔ]\s*以下(?!不可)/i))) maxT = +m[1];
    if ((m = s.match(/(\d+)\s*[tｔ]\s*以下不可/i))) minT = +m[1] + 0.1;
    const tags = [];
    if (/予約/.test(s)) tags.push("予約");
    if (/リフト/.test(s)) tags.push("リフト免許");
    if (/土足禁止|上履き/.test(s)) tags.push("上履き");
    if (/帽子|ヘルメット/.test(s)) tags.push("ヘルメット");
    if (/ゲート車不可/.test(s)) tags.push("ゲート車不可");
    return { ws, we, maxT, minT, tags, text: s };
  }
  const LAYER = { "サンヨー": ["サンヨー", "サンヨー食品"], "大塚": ["大塚食品", "大塚"], "三幸": ["三幸製菓", "三幸"], "エース": ["エースコック", "エース"] };
  function hav(a, b) { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dg = (b.lng - a.lng) * r;
    const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); }
  /* pins: [[layer,name,desc,lng,lat]]; dest: {name, owners:[...], names:[...], loc:{lat,lng}|null}; manual: {destName: pinIndex|-1} */
  function prepare(pins) { return pins.map((p, i) => ({ i, layer: p[0], name: p[1], desc: p[2], lng: +p[3], lat: +p[4], n: norm(p[1]), info: parseDesc(p[2]) })); }
  function match(P, dest) {
    const layers = new Set((dest.owners || []).flatMap(o => LAYER[o] || [o]));
    const cands = [];
    for (const p of P) {
      const pc = comps(p.n), pk = core(p.n);
      let s = 0;
      for (const [ni, nm] of dest.names.entries()) { const n = norm(nm); if (!n) continue;
        const dc = comps(n);
        // ピン側の会社名が届先名に無ければ別の会社（例：ピン「加藤産業小牧」と届先「大光小牧」）
        if (pc.length && !pc.some(c => dc.includes(c))) continue;
        const k = core(n);
        let d = dice(k, pk);
        if ((pk.length >= 2 || (pk.length === 1 && pc.length)) && k.includes(pk)) d = Math.max(d, 0.7 + 0.25 * Math.min(1, pk.length / Math.max(k.length, 1)));
        if (!pk.length && pc.length && dc.length) d = Math.max(d, 0.6);
        d = (0.85 * d + 0.15 * dice(n, p.n)) * (ni === 0 ? 1 : 0.97);
        s = Math.max(s, d); }
      if (s < 0.45) continue;
      let km = null;
      if (dest.loc) { km = hav(dest.loc, p); if (km > 15 || (km > 10 && s < 0.8)) continue; s += km < 6 ? 0.05 : 0; }
      s += layers.has(p.layer) || [...layers].some(l => p.layer.startsWith(l)) ? 0.1 : 0;
      cands.push({ p, s, km });
    }
    cands.sort((a, b) => b.s - a.s);
    const best = cands[0];
    const ok = best && best.s >= 0.6 && (!cands[1] || best.s - cands[1].s >= 0.04 || best.p.n === cands[1].p.n || hav(best.p, cands[1].p) < 0.5);
    return { best: ok ? best : null, cands: cands.slice(0, 5) };
  }
  return { norm, dice, parseDesc, prepare, match, hav };
})();
if (typeof module !== "undefined") module.exports = Pins;

