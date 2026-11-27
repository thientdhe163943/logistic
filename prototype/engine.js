/* ===== 計算エンジン（在庫・配車・請求SYS の数式を移植） ===== */
const Engine = (() => {
  const num = v => { if (v == null) return 0; const n = parseFloat(String(v).replace(/[,，\s]/g, "")); return isNaN(n) ? 0 : n; };
  const numOrNull = v => { if (v == null || String(v).trim() === "") return null; const n = parseFloat(String(v).replace(/[,，\s]/g, "")); return isNaN(n) ? null : n; };
  const t = v => (v == null ? "" : String(v)).replace(/^[\s　]+|[\s　]+$/g, "");
  // Excelで開いたときと同じ扱い：数字だけのコードは先頭の0を落とし、桁数指定があればそろえる
  function normCode(v, pad) {
    let s = t(v);
    if (/^\d+$/.test(s) && s.length <= 15) {
      s = String(Number(s));
      if (pad > 0 && s.length < pad) s = s.padStart(pad, "0");
    }
    return s;
  }
  function parseAddr(text) {
    let s = t(text).replace(/[\s\u3000]+/g, "");
    let area = "";
    const m = s.match(/^(北海道|東京都|大阪府|京都府|.{2,3}?県)/);
    if (m) { area = m[1].replace(/[都府県]$/, ""); s = s.slice(m[1].length); if (s.startsWith(m[1])) s = s.slice(m[1].length); }
    const c = s.match(/^(.+?郡.+?[町村])(?![町村])/) || s.match(/^(.+?市.+?区)(?![区])/) || s.match(/^(.+?[市区町村])(?![市区町村])/);
    return { area, city: c ? c[1] : "" };
  }
  const vendorCode = v => { const s = t(v); return /^\d+(\.\d+)?$/.test(s) ? String(Number(s)) : s; };

  /* マスタの索引を作る */
  function hav(a, b) { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dg = (b.lng - a.lng) * r;
    const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); }
  function buildIndex(cfg, stores, products, jis) {
    const owners = {}; cfg.owners.forEach(o => owners[o.name] = o);
    const storeIdx = {};
    stores.forEach(s => {
      const o = owners[s[0]] || {};
      const key = s[0] + "_" + normCode(s[1], num(o.storePad));
      if (!(key in storeIdx)) storeIdx[key] = s;
    });
    // 統一届先名ごとの属性（緯度・経度・時間・固定ドライバー：最初に入っている値）
    const dest = {};
    stores.forEach(s => {
      const name = t(s[3]) || t(s[2]); if (!name) return;
      const d = dest[name] || (dest[name] = { lat: null, lng: null, ws: "", we: "", fixed: "", text: "" });
      d.text += " " + t(s[2]) + " " + t(s[7]) + " " + t(s[8]);
      if (d.lat == null && numOrNull(s[9]) != null && numOrNull(s[10]) != null) { d.lat = numOrNull(s[9]); d.lng = numOrNull(s[10]); }
      if (!d.ws && t(s[11])) d.ws = t(s[11]);
      if (!d.we && t(s[12])) d.we = t(s[12]);
      if (!d.fixed && t(s[13])) d.fixed = t(s[13]);
    });
    const prodIdx = {};
    products.forEach(p => {
      const o = owners[p[0]] || {};
      const key = p[0] + "_" + normCode(p[1], num(o.itemPad));
      if (!(key in prodIdx)) prodIdx[key] = p;
    });
    // 地区コード：ネットの一覧（全国地方公共団体コード・役所位置）から距離を推定し、上書き表があればそちらを使う
    const distIdx = {}, jisByName = {};
    const dp = cfg.dispatch || {}, rf = num(dp.road) || 1.3, dep = num(dp.tariffLat) && num(dp.tariffLng) ? { lat: num(dp.tariffLat), lng: num(dp.tariffLng) } : { lat: num(dp.depotLat), lng: num(dp.depotLng) };
    (jis || []).forEach(([code, area, city, lat, lng]) => {
      distIdx[code] = { code, area, city, lat, lng, est: Math.round(hav(dep, { lat, lng }) * rf * 10) / 10, km: 0, src: "" };
      jisByName[area + "|" + city] = distIdx[code];
    });
    Object.values(distIdx).forEach(d => { d.km = d.est; d.src = `推定（${t(dp.tariffAddr) || "センター"}から役所まで直線×${rf}）`; });
    (cfg.districts || []).forEach(x => { const k = t(x[0]).replace(/\.0+$/, "").slice(0, 5); if (!k) return;
      const d = distIdx[k] || (distIdx[k] = { code: k, area: t(x[1]), city: t(x[2]), lat: null, lng: null, est: 0, km: 0, src: "" });
      if (num(x[3]) > 0) { d.km = num(x[3]); d.src = t(x[4]) || "上書き"; } });
    const vendorIdx = {};
    (cfg.vendors || []).forEach(v => { if (v.owner && t(v.code) !== "") vendorIdx[v.owner + "_" + vendorCode(v.code)] = v; });
    const ranks = (cfg.ranks || []).filter(r => r.rank).slice().sort((a, b) => num(a.min) - num(b.min));
    const areaPrice = {}; (cfg.areaPrice || []).forEach(a => areaPrice[a.area] = num(a.price));
    return { owners, storeIdx, dest, prodIdx, vendorIdx, ranks, areaPrice, distIdx, jisByName };
  }

  /* 商品の採用才数（商品マスタM列の式） */
  function productSai(p, o, g) {
    if (!p) return { sai: 0, state: "未登録" };
    const [, , , , , L, W, H, direct, kz, kg] = p;
    if (t(direct) !== "") return { sai: num(direct), state: "登録" };
    if (num(L) > 0 && num(W) > 0 && num(H) > 0) return { sai: num(L) * num(W) * num(H) / (num(o.saiMm3) > 0 ? num(o.saiMm3) : num(g.saiMm3)), state: "登録" };
    if (t(kz) !== "") return { sai: num(kz) * num(g.kanzanSai), state: "換算" };
    if (num(kg) > 0 && num(o.estSaiPerKg) > 0) return { sai: num(kg) * num(o.estSaiPerKg), state: "重量推定" };
    const d = num(o.deemSai);
    return { sai: d, state: d > 0 ? "みなし" : "未設定" };
  }
  function rankOf(sai, ix) { let r = ""; for (const k of ix.ranks) if (sai >= num(k.min)) r = k.rank; return r; }

  /* 取込データ（行×列の文字列）→ 明細（出荷明細(作業) の式） */
  /* 日付の表記（20261030・2026/10/30・10/30/26 など）→ YYYY-MM-DD */
  function isoOf(v) { const x = t(v).normalize("NFKC").replace(/[年月.]/g, "/").replace(/日/, ""); let m;
    if ((m = x.match(/^(20\d{2})(\d{2})(\d{2})$/))) return `${m[1]}-${m[2]}-${m[3]}`;
    if ((m = x.match(/^(20\d{2})[\/-](\d{1,2})[\/-](\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    if ((m = x.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/))) return `20${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
    if (/^\d{5}$/.test(x) && +x > 40000 && +x < 60000) { const d = new Date(Math.round((+x - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
    return ""; }
  /* 名寄せ用の住所キー：市区町村＋（大字・字・町を除いた）町名＋最初の番地。表記ゆれ（番地/－/の・全角）を吸収 */
  function addrKey(addr, city) {
    let s = String(addr || "").normalize("NFKC").replace(/[\s　]/g, "").replace(/[（(][^）)]*[）)]/g, "").replace(/^取込の住所:/, "");
    if (!s || /^位置:/.test(s)) return "";
    s = s.replace(/^(東京都|北海道|(?:京都|大阪)府|.{2,3}県)/, "");
    const c = String(city || "").normalize("NFKC").replace(/[\s　]/g, "").replace(/^.+?郡/, "");
    if (!c) return ""; const ci = s.indexOf(c); if (ci < 0) return ""; s = s.slice(ci + c.length);
    const kn = k => { const d = "〇一二三四五六七八九"; if (k === "十") return 10; if (k.includes("十")) { const [a, b] = k.split("十"); return (a ? d.indexOf(a) : 1) * 10 + (b ? d.indexOf(b) : 0); } return Number([...k].map(c => d.indexOf(c)).join("")); };
    s = s.replace(/([〇一二三四五六七八九十]+)(?=丁目|番地?|号)/g, m => String(kn(m)));
    s = s.replace(/[ー－‐−―~〜]/g, "-").replace(/丁目|番地の|番地|番|号/g, "-").replace(/大字|字|町/g, "").replace(/の(?=\d)/g, "-");
    const m = s.match(/^(\D*?)(\d+(?:-\d+)?)/); if (!m || !m[1]) return "";
    return c + "|" + m[1] + m[2];
  }
  function parseOwner(o, rows, g) {
    const c = o.col || {}; const at = (row, n) => (n > 0 ? (row[n - 1] ?? "") : "");
    const out = [];
    for (let i = Math.max(1, num(c.start) || 1) - 1; i < rows.length; i++) {
      const row = rows[i];
      let code;
      if (!(num(c.item) > 0)) code = t(at(row, c.store)) === "" ? "" : "(合計)";
      else code = normCode(at(row, c.item), num(o.itemPad));
      if (code === "") continue;
      // 絞込値は「,」区切りで複数可（どれかに一致すれば取り込む）
      const fv = v => String(v ?? "").split(/[,、]/).map(x => t(x).normalize("NFKC")).filter(Boolean);
      if (num(c.filter) > 0 && fv(c.filterVal).length && !fv(c.filterVal).includes(t(at(row, c.filter)).normalize("NFKC"))) continue;
      if (num(c.filter2) > 0 && fv(c.filterVal2).length && !fv(c.filterVal2).includes(t(at(row, c.filter2)).normalize("NFKC"))) continue;
      let dims = null;
      if (num(c.dims) > 0) { const a = num(at(row, c.dims)), b = num(at(row, c.dims + 1)), h = num(at(row, c.dims + 2)); if (a * b * h > 0) dims = a * b * h / num(g.saiMm3); }
      out.push({
        owner: o.name,
        store: normCode(at(row, c.store), num(o.storePad)),
        storeName: t(at(row, c.storeName)) + (num(c.storeName2) > 0 ? t(at(row, c.storeName2)) : ""),
        item: code,
        qty: num(at(row, c.qty)),
        kanzanD: num(c.kanzan) > 0 ? num(at(row, c.kanzan)) : null,
        weightD: num(c.weight) > 0 ? num(at(row, c.weight)) : null,
        vendor: num(c.vendor) > 0 ? vendorCode(at(row, c.vendor)) : "",
        saiD: dims,
        itemName: num(c.itemName) > 0 ? t(at(row, c.itemName)) : "",
        addr: [c.pref, c.addr, c.addr2].filter(n => num(n) > 0).map(n => t(at(row, n))).join("").replace(/^(.{2,3}?[都道府県])[\s　]*\1/, "$1"),
        district: num(c.district) > 0 ? t(at(row, c.district)).replace(/\.0+$/, "") : "",
        date: num(c.date) > 0 ? isoOf(at(row, c.date)) : "",
        lot: num(c.lot) > 0 ? t(at(row, c.lot)) : "",
        lbbd: num(c.lbbd) > 0 ? isoOf(String(at(row, c.lbbd)).replace(/-/g, "")) || "" : ""
      });
    }
    return out;
  }

  /* 明細 → 出荷一覧（才数・重量・配送料・チェック） */
  function computeLines(raw, cfg, ix, tariff) {
    const g = cfg.general;
    const lines = raw.map(r => {
      const o = ix.owners[r.owner] || {};
      const st = ix.storeIdx[r.owner + "_" + r.store];
      // 届先名はデータ（各メーカー）の納品先名をそのまま使う。店舗マスタの配送先名は、店舗情報（位置・納品時間など）を引くためにだけ使う
      const destM = st && t(st[3]) ? t(st[3]) : r.storeName;
      const dest = String(r.storeName || "").trim() || destM;
      let area = st ? t(st[4]) : "", km = st ? num(st[5]) : 0, city = st ? t(st[8]) : "";
      // 店舗マスタに無い・地域が空のときは、取込データの住所から地域と市区町村を拾う
      if ((!area || !city) && r.addr) { const ad = parseAddr(r.addr); if (!area) area = ad.area; if (!city) city = ad.city; }
      if ((!area || !city) && r.district) { const dd = ix.distIdx[String(r.district).slice(0, 5)]; if (dd) { if (!area) area = dd.area; if (!city) city = dd.city; } }
      // 距離：地区コードの距離表を優先（大塚）。表に無ければ店舗マスタの距離km
      let kmSrc = km ? "店舗マスタ" : "";
      if (r.district) { const dd = ix.distIdx[r.district.slice(0, 5)]; if (dd && dd.km > 0) { km = dd.km; kmSrc = "地区コード " + dd.code + "・" + dd.src; } else kmSrc = (kmSrc ? kmSrc + "（" : "") + "地区コード未登録" + (kmSrc ? "）" : ""); }
      const total = r.item === "(合計)";
      const p = ix.prodIdx[r.owner + "_" + r.item];
      const ps = productSai(p, o, g);
      const name = total ? "（店舗合計）" : (p ? t(p[2]) : (r.itemName || "★マスタ未登録"));
      const unit = total ? (o.unit || "") : (p ? t(p[3]) : "");
      let saiU, sai;
      if (total) { sai = num(r.kanzanD) * num(g.kanzanSai); saiU = r.qty ? sai / r.qty : 0; }
      else { saiU = r.saiD > 0 ? r.saiD : (p ? ps.sai : 0); sai = r.qty * saiU; }
      const kanzan = r.kanzanD != null ? r.kanzanD : r.qty * (p ? num(p[9]) : 0);
      const rank = (p && o.deliv === "ランク" && ps.sai > 0) ? rankOf(ps.sai, ix) : "";
      let weight;
      if (r.weightD != null) weight = r.weightD;
      else if (p && num(p[10]) > 0) weight = r.qty * num(p[10]);
      else weight = sai * num(o.deemKg);
      // 業者コードの頭（営業所コード「05」など）が抜けているデータもあるので、見つからなければ下の桁が同じ業者（1件だけのとき）を使う
      let vend = r.vendor ? ix.vendorIdx[r.owner + "_" + r.vendor] : null;
      if (!vend && r.vendor && /^\d+$/.test(r.vendor)) { const c = Object.keys(ix.vendorIdx).filter(k => k.startsWith(r.owner + "_") && /^\d+$/.test(k.slice(r.owner.length + 1)) && k.slice(r.owner.length + 1).endsWith(r.vendor) && k.length > r.owner.length + 1 + r.vendor.length); if (c.length === 1) vend = ix.vendorIdx[c[0]]; }
      const assign = vend ? t(vend.assign) : "";
      const charge = !r.vendor || !assign ? 1 : (t(vend && vend.charge) === "○" ? 1 : 0);
      return { ...r, dest, destM, area, km, kmSrc, city, total, itemName: name, unit, saiU, sai, kanzan, rank, weight,
        deliv: o.deliv || "", vendorKnown: !r.vendor || !!vend, assign, charge, own: assign ? 0 : 1, prodState: p ? ps.state : (total ? "" : "未登録"), fee: 0, check: "" };
    });
    // 大塚：届先ごとの合計重量（重量タリフ）
    const grpW = {};
    lines.forEach(l => { if (l.deliv === "重量タリフ") { const k = l.owner + "|" + l.dest + "|" + l.own; grpW[k] = (grpW[k] || 0) + l.weight; } });
    const seen = {}; const o0 = l => ix.owners[l.owner] || {};
    lines.forEach(l => {
      const o = ix.owners[l.owner] || {};
      const price = num(o.delivPrice);
      let fee = 0;
      switch (l.deliv) {
        case "換算": fee = l.kanzan * price; break;
        case "ランク": { const rk = ix.ranks.find(x => x.rank === l.rank); fee = rk ? l.qty * num(rk.prices && rk.prices[l.area]) : 0; break; }
        case "地域ケース": fee = l.qty * (ix.areaPrice[l.area] || 0); break;
        case "重量タリフ": {
          const k = l.owner + "|" + l.dest + "|" + l.own; l.groupW = grpW[k];
          if (!seen[k]) { seen[k] = 1; const tf = tariffCalc(tariff, l.km, grpW[k], o); fee = tf.fee; l.tariffNote = tf.note; }
          break;
        }
        case "才数": fee = l.sai * price; break;
        case "ケース": fee = l.qty * price; break;
      }
      l.fee = l.charge * fee;
      // チェック（出荷一覧W列）
      let ck = "";
      if (l.itemName === "★マスタ未登録") ck = "商品未登録";
      else if (!(l.saiU > 0)) ck = "才数未設定";
      else if (!l.vendorKnown) ck = "業者未登録";
      else if (l.deliv === "重量タリフ") {
        const gw = grpW[l.owner + "|" + l.dest + "|" + l.own] || 0;
        if (l.district && !ix.distIdx[l.district.slice(0, 5)]) ck = "地区コード未登録"; else if (!l.km) ck = "距離未設定"; else if (!l.weight) ck = "重量なし"; else if (tariffOut(tariff, l.km, Math.min(gw, num(o0(l).tariffSplitKg) || gw))) ck = "タリフ外";
      } else if ((l.deliv === "ランク" || l.deliv === "地域ケース") && !l.fee) ck = "単価なし";
      else if (l.prodState === "みなし") ck = "才数みなし";
      if (!ck && !l.area && !l.total && !ix.storeIdx[l.owner + "_" + l.store]) ck = "店舗未登録";
      l.check = ck;
    });
    return lines;
  }
  /* タリフ表：行＝重量（以上〜以下）、列＝距離（以上〜以下）。値は「以上」の欄で引く（タリフ計算シートのMATCHと同じ） */
  function normTariff(tf) {
    if (!tf) return null;
    if (tf.dLo) return tf;
    if (!tf.d || !tf.d.length) return { dLo: [], dHi: [], wLo: [], wHi: [], v: [] };
    const lo = a => a.map((x, i) => i ? a[i - 1] + 1 : 1);
    return { name: tf.name || "", dLo: lo(tf.d), dHi: tf.d, wLo: lo(tf.w), wHi: tf.w, v: tf.v };
  }
  const band = (lo, x) => { let i = 0; for (let k = 0; k < lo.length; k++) if (lo[k] <= x) i = k; return i; };
  function tariffOut(tf0, km, w) { const tf = normTariff(tf0); return !tf || !tf.dLo.length || km > tf.dHi[tf.dHi.length - 1] || w > tf.wHi[tf.wHi.length - 1]; }
  function tariffBase(tf0, km, w) {
    const tf = normTariff(tf0);
    if (!tf || !km || !w || tariffOut(tf, km, w)) return 0;
    return num(tf.v[band(tf.wLo, w)] && tf.v[band(tf.wLo, w)][band(tf.dLo, km)]);
  }
  /* 区切り重量（12t）を超えたら「区切り重量の金額×回数＋残りの金額」。最後に倍率（×1.1）を掛けて円未満四捨五入 */
  function tariffCalc(tf, km, w, o) {
    const S = num(o && o.tariffSplitKg), M = num(o && o.tariffMult) || 1;
    let base, note;
    if (S > 0 && w > S) { const n = Math.floor(w / S), rem = Math.round((w - n * S) * 1000) / 1000;
      const a = tariffBase(tf, km, S), b = rem > 0 ? tariffBase(tf, km, rem) : 0; base = a * n + b;
      note = `${num(S / 1000)}t分 ${a.toLocaleString()}円×${n}` + (rem > 0 ? `＋${Math.round(rem).toLocaleString()}kg分 ${b.toLocaleString()}円` : ""); }
    else { base = tariffBase(tf, km, w); note = `${Math.round(w).toLocaleString()}kg分 ${base.toLocaleString()}円`; }
    const fee = Math.round(base * M);
    return { base, fee, note: note + (M !== 1 ? ` ×${M}` : "") + ` ＝ ${fee.toLocaleString()}円（${km}km）` };
  }
  function tariffFee(tf, km, w, o) { return tariffCalc(tf, km, w, o).fee; }

  /* 届先ごとにまとめる（配車表） */
  function deliveries(lines, cfg) {
    const map = new Map();
    lines.forEach(l => {
      if (!l.own) return;
      let d = map.get(l.dest);
      if (!d) { d = { dest: l.dest, area: l.area, city: l.city, km: l.km, district: l.district || "", addr: l.addr || "", saiBy: {}, sai: 0, weight: 0, qty: 0, fee: 0, owners: new Set() }; map.set(l.dest, d); }
      d.saiBy[l.owner] = (d.saiBy[l.owner] || 0) + l.sai;
      const ob = (d.by = d.by || {})[l.owner] || (d.by[l.owner] = { qty: 0, kg: 0, fee: 0, sai: 0 });
      ob.qty += l.qty; ob.kg += l.weight; ob.fee += l.fee; ob.sai += l.sai;
      d.sai += l.sai; d.weight += l.weight; d.qty += l.qty; d.fee += l.fee; d.owners.add(l.owner);
    });
    return [...map.values()];
  }
  /* 幹線一括のルール：届先名の指定 ＞ 市区町村の指定 ＞ 県だけの指定（同じ条件なら下の行）。荷主の指定があればその荷主の荷物を含む届先だけ。
     幹線に「自社便」と書いた行は、上位のルールで幹線に回さない（例外）指定 */
  function trunkRule(cfg, area, city, dest, owners, nameOnly) {
    const nz = x => String(x || "").normalize("NFKC").replace(/[\s　㈱()（）\u2063]|株式会社/g, "");
    const own = r => !t(r.owner) || (owners && [...owners].includes(t(r.owner)));
    const rules = (cfg.trunkRules || []).filter(r => t(r.trunk) && own(r));
    const out = (hit, by) => t(hit.trunk) === "自社便" ? { none: true } : { trunk: t(hit.trunk), by };
    let hit = null; const dns = (Array.isArray(dest) ? dest : [dest]).map(nz);
    rules.forEach(r => { if (!t(r.name)) return; const ks = String(r.name).split(/[\s、,]+/).map(nz).filter(Boolean); if (ks.length && dns.some(dn => ks.every(k => dn.includes(k))) && (!t(r.area) || t(r.area) === area)) hit = r; });
    if (hit) return out(hit, "一括(届先)");
    if (nameOnly) return null;
    const cg = x => String(x || "").replace(/^.+?郡/, ""); rules.forEach(r => { if (!t(r.name) && t(r.area) === area && t(r.city) && (city.startsWith(t(r.city)) || cg(city).startsWith(cg(t(r.city))))) hit = r; });
    if (hit) return out(hit, "一括(市区町村)");
    rules.forEach(r => { if (!t(r.name) && t(r.area) === area && !t(r.city)) hit = r; });
    return hit ? out(hit, "一括(県)") : null;
  }
  return { addrKey, num, numOrNull, t, hav, parseAddr, normTariff, tariffBase, tariffCalc, normCode, vendorCode, buildIndex, productSai, parseOwner, computeLines, deliveries, trunkRule, tariffFee };
})();
if (typeof module !== "undefined") module.exports = Engine;

