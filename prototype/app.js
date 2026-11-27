/* ===== 在庫・配車・請求SYS（Web版） ===== */
const OWN_EXCL = /幹線|路線/;
const S = {
  db: null, dl: null, user: null, ready: false,
  cfg: null, stores: [], products: [], tariff: null, ix: null, jis: [], jisInfo: null, pinsRaw: [], pins: [], pinsInfo: null, pinCache: {},
  date: isoDate(addDays(new Date(), 0)), day: null, raw: {}, lines: [], dels: [], routes: {}, sol: null,
  tab: "import", month: isoDate(new Date()).slice(0, 7),
  act: null, actMonth: null, inv: null, bill: null,
  mtab: "stores", mq: "", mEdit: null, dirty: false, unsubDay: null
};
const $ = s => document.querySelector(s);
/* 届先キー：同じ届先でもメーカー（荷主）ごとに別の箱にするため、見えない印（U+2063×荷主番号）を名前の後ろに付けている */
const MK = "\u2063"; const baseDest = s => String(s ?? "").replace(/\u2063+/g, "");
const escK = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const esc = s => baseDest(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const N = (v, d = 0) => { const n = Number(v); return isNaN(n) ? "" : n.toLocaleString("ja-JP", { minimumFractionDigits: d, maximumFractionDigits: d }); };
/* 配車の基準単位：換算（才数 ÷ 換算1あたりの才数） */
const KZ = s => (Number(s) || 0) / (Engine.num(S.cfg && S.cfg.general && S.cfg.general.kanzanSai) || 1.72);
const yen = v => "¥" + N(Math.round(v || 0));
const clone = o => JSON.parse(JSON.stringify(o ?? null));
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function isoDate(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function monthDays(m) { const [y, mo] = m.split("-").map(Number); return new Date(y, mo, 0).getDate(); }
function prevMonth(m) { const [y, mo] = m.split("-").map(Number); const d = new Date(y, mo - 2, 1); return isoDate(d).slice(0, 7); }
let toastT; function toast(m, bad) { const t = $("#toast"); t.textContent = m; t.className = "toast" + (bad ? " bad" : ""); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3200); }
function busy(on, msg) { $("#busy").hidden = !on; if (msg) $("#busyMsg").textContent = msg; }

/* ---------- 保存先 ---------- */
const DB = {
  async get(col, id) { const s = await S.db.collection(col).doc(id).get(); return s.exists ? clone(s.data()) : null; },
  async set(col, id, data) { await S.db.collection(col).doc(id).set(data); },
  async del(col, id) { await S.db.collection(col).doc(id).delete(); },
  async where(col, f, v) { const q = await S.db.collection(col).where(f, "==", v).limit(1000).get(); return q.docs.map(d => ({ id: d.id, ...clone(d.data()) })); }
};
function dbErr(e) { const c = e && e.code; if (c === "quota_exceeded") return "保存容量の上限に達しました。古い実績の整理が必要です。"; if (c === "invalid_argument") return "保存できませんでした（編集の権限がないか、データが大きすぎます）。"; return "保存できませんでした。通信状態を確認してもう一度お試しください。"; }

async function loadMasters() {
  const meta = await DB.get("master", "meta");
  S.cfg = await DB.get("master", "config");
  if (!meta || !S.cfg) { S.cfg = S.cfg || emptyConfig(); S.stores = []; S.products = []; S.tariff = Engine.normTariff({ d: [], w: [], v: [] }); buildIx(); return false; }
  const load = async (p, n) => { let a = []; for (let i = 0; i < n; i++) { const d = await DB.get("master", p + "-" + i); if (d) a = a.concat(d.rows || []); } return a; };
  S.stores = await load("stores", meta.stores || 0);
  S.products = await load("products", meta.products || 0);
  const p0 = await DB.get("master", "pins-0"); S.pinsRaw = p0 ? p0.rows || [] : []; S.pinsInfo = p0 ? { source: p0.source, url: p0.url, at: p0.at } : null; S.pins = Pins.prepare(S.pinsRaw); S.pinCache = {};
  const j0 = await DB.get("master", "jis-0"); S.jis = j0 ? j0.rows || [] : []; S.jisInfo = j0 ? { source: j0.source, url: j0.url } : null;
  const t0 = await DB.get("master", "tariff-0");
  const tv = await load("tariff", meta.tariff || 0);
  S.tariff = t0 && t0.dLo ? { name: t0.name || "", dLo: t0.dLo, dHi: t0.dHi, wLo: t0.wLo, wHi: t0.wHi, v: tv } : Engine.normTariff({ d: t0 ? t0.d : [], w: t0 ? t0.w : [], v: tv });
  buildIx(); return true;
}
function emptyConfig() { return { general: { saiMm3: 27800000, kanzanSai: 1.72, tax: 0.1, issuer: "", issuerAddr: "" }, owners: [], vtypes: [], areaPrice: [], rankRegions: [], ranks: [], vehicles: [], vendors: [], trunkRules: [], dispatch: { depotLat: 35.315, depotLng: 136.84, start: "07:00", end: "19:00", speed: 30, road: 1.3, svcBase: 15, svcPer: 0.05, rangeKm: 100, farTrunk: "路線便" }, places: [], prefs: [] }; }
function buildIx() { S.ix = Engine.buildIndex(S.cfg, S.stores, S.products, S.jis); }
async function saveChunks(prefix, rows, size, extra0) {
  const meta = (await DB.get("master", "meta")) || {};
  const n = Math.max(1, Math.ceil(rows.length / size));
  for (let i = 0; i < n; i++) await DB.set("master", prefix + "-" + i, Object.assign({ rows: rows.slice(i * size, (i + 1) * size) }, i === 0 && extra0 ? extra0 : {}));
  for (let i = n; i < (meta[prefix] || 0); i++) await DB.del("master", prefix + "-" + i);
  meta[prefix] = n; meta.updatedAt = new Date().toISOString();
  await DB.set("master", "meta", meta);
}
async function saveConfig() { await DB.set("master", "config", S.cfg); const meta = (await DB.get("master", "meta")) || {}; meta.updatedAt = new Date().toISOString(); await DB.set("master", "meta", meta); }

/* ---------- 車両 ---------- */
function vehCap(v) {
  const k = Engine.num(S.cfg.general.kanzanSai) || 1.72;
  if (Engine.num(v.maxKz) > 0) return Engine.num(v.maxKz) * k;
  if (Engine.num(v.maxSai) > 0) return Engine.num(v.maxSai);
  const t = vtypeOf(v);
  if (!t) return 0;
  if (Engine.num(t.maxSai) > 0) return Engine.num(t.maxSai);
  return Engine.num(t.kanzan) * Engine.num(S.cfg.general.kanzanSai);
}
const isOwnVeh = v => v && !OWN_EXCL.test(v.type || "");
const vehTons = v => { const m = String(v.type || "").normalize("NFKC").match(/(\d+(?:\.\d+)?)\s*t/i); return m ? +m[1] : null; };
function vehKg(v) { if (Engine.num(v.maxKg) > 0) return Engine.num(v.maxKg); const t = vtypeOf(v); if (t && Engine.num(t.maxKg) > 0) return Engine.num(t.maxKg); const tn = vehTons(v); return tn ? tn * 1000 : 0; }
const vtypeOf = v => { const n = x => String(x || "").normalize("NFKC").replace(/\s/g, "").toLowerCase(); return (S.cfg.vtypes || []).find(x => n(x.type) === n(v.type)); };
/* 上に固定する車両（配車条件の「上に固定する車両」の順）→ そのほかは車両マスタの順 */
const topVehicles = () => String((S.cfg.dispatch || {}).topVehicles ?? "玉腰,ランド定期,竹本,齋藤,山岸").split(/[,、\s]+/).map(x => x.trim()).filter(Boolean);
const ownVehicles = () => { const top = topVehicles(); const rk = v => { const i = top.indexOf(v.driver); return i < 0 ? 1e3 + v.id : i; };
  // 「車格・積載の制限なし」（本社共配便など）：車格の制限も、積載・重量の上限も見ない
  return (S.cfg.vehicles || []).map((v, id) => { const free = isFreeVeh(v); return { ...v, id, free, cap: free ? null : vehCap(v), tons: free ? null : vehTons(v), capKg: free ? 0 : vehKg(v), top: top.includes(v.driver) }; }).filter(v => isOwnVeh(v) && v.driver).sort((a, b) => rk(a) - rk(b)); };
const vx = v => ({ tons: v.tons, kg: v.capKg });
function isFreeVeh(v) { return v && (v.free === true || v.free === "○" || v.free === "true"); }
/* 届先dをその車両に積めるか（納品時間・車格は絶対。積載・重量は超えても積めるが赤く表示） */
function canPlace(d, driver) {
  const v = ownVehicles().find(x => x.driver === driver); if (!v) return { ok: true };
  const cur = S.routes[driver]; const idx = (cur ? cur.order : []).filter(i => i !== d.i).concat([d.i]);
  const ord = routeOrder(v, idx); const ev = S.sol.evalRoute(ord, v.cap, vx(v)); const before = cur ? cur.ev : { late: 0, vehNG: 0, overTime: false };
  const lateRow = ev.rows.find(w => w.late);
  // 納品時間・帰着の上限は「お知らせ」だけ：手で積むときは積める（自動配車では守る）
  const warns = [];
  if (ev.late > (before.late || 0)) { const o = S.dels[lateRow.s]; warns.push(`納品時間に遅れます：${o.dest} ${Solver.fmt(lateRow.arrive)}着（指定〜${Solver.fmt(o.we)}）`); }
  if (ev.vehNG > (before.vehNG || 0)) { const w = ev.rows.find(w => w.vehNG); const o = S.dels[w.s]; return { ok: false, ev, v, reason: `車格が合いません：${o.dest}（${o.maxT != null ? o.maxT + "t以下" : Math.floor(o.minT) + "t以下不可"}）` }; }
  if (ev.overTime && !before.overTime) warns.push(`帰着が上限 ${S.cfg.dispatch.end} を超えます（${Solver.fmt(ev.end)}帰着）`);
  return { ok: true, ev, v, warn: warns.join("／") };
}
const vehByDriver = name => (S.cfg.vehicles || []).find(v => v.driver === name);

/* ---------- 1日のデータ ---------- */
const RAWF = ["store", "storeName", "item", "qty", "kanzanD", "weightD", "vendor", "saiD", "itemName", "addr", "district", "date", "lot", "lbbd"];
const packRaw = r => RAWF.map(k => r[k] ?? null);
const unpackRaw = (owner, a) => { const o = { owner }; RAWF.forEach((k, i) => o[k] = a[i]); return o; };

async function loadDay() {
  if (S.unsubDay) { S.unsubDay(); S.unsubDay = null; }
  S.day = { date: S.date, files: {}, assign: [], confirmed: false }; S.raw = {};
  if (S.db) {
    const d = await DB.get("days", S.date); if (d) S.day = Object.assign(S.day, d);
    for (let i = 0; i < S.cfg.owners.length; i++) { const o = S.cfg.owners[i]; const r = await DB.get("dayraw", S.date + "_" + i); if (r && r.owner === o.name) S.raw[o.name] = (r.rows || []).map(a => unpackRaw(o.name, a)); }
    const myDate = S.date;
    S.unsubDay = S.db.collection("days").doc(S.date).onSnapshot(async snap => {
      if (myDate !== S.date || !snap.exists || snap.metadata.hasPendingWrites) return;
      const d = clone(snap.data());
      if (JSON.stringify(d) === JSON.stringify(S.day)) return;
      const filesChanged = JSON.stringify(d.files || {}) !== JSON.stringify(S.day.files || {});
      S.day = Object.assign({ date: S.date, files: {}, assign: [], confirmed: false }, d);
      if (filesChanged) { for (let i = 0; i < S.cfg.owners.length; i++) { const o = S.cfg.owners[i]; const r = await DB.get("dayraw", S.date + "_" + i); S.raw[o.name] = r && r.owner === o.name ? (r.rows || []).map(a => unpackRaw(o.name, a)) : []; } }
      recompute(); render();
    }, () => {});
  }
  recompute();
}
async function saveDay() { if (!S.db) return; try { await DB.set("days", S.date, S.day); } catch (e) { toast(dbErr(e), true); } }

function placeOf(area, city, text) {
  area = (area || "").replace(/[県府都]$/, ""); city = (city || "").replace(/[\s\u3000]/g, "");
  const P = S.cfg.places || [];
  const find = c0 => { let best = null;
    for (const [a, c, la, lo] of P) { if (area && a !== area) continue; if (c === c0) return { lat: +la, lng: +lo, q: "市区町村" };
      if ((c0.startsWith(c) || c.startsWith(c0)) && (!best || c.length > best.c.length)) best = { c, lat: +la, lng: +lo }; }
    return best ? { lat: best.lat, lng: best.lng, q: "市区町村" } : null; };
  if (city) { const r = find(city); if (r) return r;
    const J = S.ix && S.ix.jisByName; if (J) { let j = J[area + "|" + city]; if (!j) { const c2 = city.replace(/^.+?郡/, ""); j = J[area + "|" + c2]; }
      if (j) return { lat: j.lat, lng: j.lng, q: "市区町村" }; } }
  // 市区町村が空欄・表に無いときは、店舗名・備考の住所から市区町村を探す
  const tx = (text || "").replace(/[\s\u3000]/g, "");
  if (tx) { let best = null; for (const [a, c, la, lo] of P) { if (area && a !== area) continue; if (c.length >= 2 && tx.includes(c) && (!best || c.length > best.c.length)) best = { c, lat: +la, lng: +lo }; }
    if (best) return { lat: best.lat, lng: best.lng, q: "市区町村" }; }
  const p = (S.cfg.prefs || []).find(x => x[0] === area); return p ? { lat: +p[1], lng: +p[2], q: "県" } : null;
}
function assignMap() { const m = {}; (S.day.assign || []).forEach(([d, w, man]) => m[d] = { d: w, m: !!man }); return m; }
function decide(d, am) {
  // 以前は店舗マスタの配送先名で保存していたので、その名前の割り当ても見る
  const mk = d.dest.slice(baseDest(d.dest).length); const alt = () => { for (const l of S.lines) if (l.dest === d.dest && l.destM) { const x = am[l.destM + mk] || am[l.destM]; if (x) return x; } return null; };
  const a = am[d.dest] || am[baseDest(d.dest)] || alt();
  if (a && a.m) return { who: a.d, by: a.d ? "手動" : "手動(未配車)" };
  const at = S.ix.dest[d.dest];
  if (at && at.fixed) return { who: at.fixed, by: "固定" };
  // 業者コードで幹線を決める荷主（大塚など）だけの届先は、県・市区町村・遠方の一括ルールを使わない（届先名の指定だけ使う）
  const byVendor = [...d.owners].every(n => /^[○◯ｏo1]$/i.test(String((S.cfg.owners.find(x => x.name === n) || {}).trunkByVendor || "").trim()));
  const tr = Engine.trunkRule(S.cfg, d.area, d.city || "", [d.dest].concat([...new Set(S.lines.filter(l => l.dest === d.dest).flatMap(l => [l.destOrig, l.destM, l.storeName].filter(Boolean)))]), d.owners, byVendor);
  if (tr && !tr.none) return { who: tr.trunk, by: tr.by };
  const dc = S.cfg.dispatch || {}; const rng = Engine.num(dc.rangeKm ?? 100), far = dc.farTrunk ?? "路線便";
  if (!byVendor && rng > 0 && far && d.km0 != null && d.km0 > rng) return { who: far, by: "一括(遠方)" };
  if (a && a.d) return { who: a.d, by: "自動" };
  return { who: "", by: "" };
}
/* 届先 → 納品先マップのピン（手で選んだもの ＞ 自動で結びつけたもの） */
function pinFor(d) {
  if (!S.pins.length) return { pin: null, by: "" };
  const link = (S.cfg.pinLinks || {})[baseDest(d.dest)] ?? (S.lines.filter(l => l.dest === d.dest).map(l => (S.cfg.pinLinks || {})[l.destM]).find(x => x != null));
  if (link === "-") return { pin: null, by: "なし（手動）" };
  if (link) { const p = S.pins.find(p => p.layer + "|" + p.name === link); if (p) return { pin: p, by: "手動" }; }
  const names = (d._names || [d.dest].concat([...new Set(S.lines.filter(l => l.dest === d.dest).flatMap(l => [l.storeName, l.destM].filter(Boolean)))])).map(baseDest);
  const key = d.dest + "|" + [...d.owners].join(",");
  if (!(key in S.pinCache)) { const j = d.city && S.ix.jisByName && (S.ix.jisByName[d.area + "|" + d.city] || S.ix.jisByName[d.area + "|" + d.city.replace(/^.+?郡/, "")]);
    const loc = j ? { lat: j.lat, lng: j.lng } : null;
    const r = Pins.match(S.pins, { names, owners: [...d.owners], loc }); S.pinCache[key] = r.best ? r.best.p : null; }
  return { pin: S.pinCache[key], by: S.pinCache[key] ? "自動" : "" };
}
function recompute() {
  const raw = []; S.cfg.owners.forEach(o => (S.raw[o.name] || []).forEach(r => raw.push(r)));
  S.lines = Engine.computeLines(raw, S.cfg, S.ix, S.tariff);
  applyNayose(S.lines);
  S.dels = Engine.deliveries(S.lines, S.cfg);
  const am = assignMap(), own = ownVehicles(), ownSet = new Set(own.map(v => v.driver));
  const dpt = { lat: +S.cfg.dispatch.depotLat, lng: +S.cfg.dispatch.depotLng }, rf = Engine.num(S.cfg.dispatch.road) || 1.3;
  S.dels.forEach((d, i) => {
    d.i = i;
    const at = S.ix.dest[d.dest] || {};
    const jd = d.district && S.ix.distIdx[d.district.slice(0, 5)];
    if (at.lat != null) { d.lat = at.lat; d.lng = at.lng; d.q = "店舗"; } else if (jd && jd.lat != null) { d.lat = jd.lat; d.lng = jd.lng; d.q = "市区町村"; } else { const p = placeOf(d.area, d.city, (at.text || "") + " " + (d.addr || "")); d.lat = p ? p.lat : null; d.lng = p ? p.lng : null; d.q = p ? p.q : null; }
    d.km0 = d.lat != null ? Solver.hav(dpt, d) * rf : null;
    d.ws = Solver.toMin(at.ws); d.we = Solver.toMin(at.we);
    // 納品先マップ（マイマップ）のピン：店舗マスタに無い情報を補う
    const pm = pinFor(d); d.pin = pm.pin; d.pinBy = pm.by;
    if (d.pin) { const inf = d.pin.info;
      if (at.lat == null) { d.lat = d.pin.lat; d.lng = d.pin.lng; d.q = "地図"; d.km0 = Solver.hav(dpt, d) * rf; }
      if (d.ws == null && d.we == null) { d.ws = inf.ws; d.we = inf.we; }
      d.maxT = inf.maxT; d.minT = inf.minT; d.tags = inf.tags; d.note = inf.text; }
    else { d.maxT = d.minT = null; d.tags = []; d.note = ""; }
    d.dec = decide(d, am);
    d.kind = !d.dec.who ? "" : ownSet.has(d.dec.who) ? "own" : "trunk";
  });
  shareWindowsByAddress();
  S.sol = Solver.make(S.cfg.dispatch, S.dels);
  S.routes = {};
  own.forEach(v => { let idx = S.dels.filter(d => d.dec.who === v.driver).map(d => d.i); if (!idx.length) return;
    let ord = routeOrder(v, idx), ev = S.sol.evalRoute(ord, v.cap, vx(v));
    // 納品時間は絶対：遅れる届先が出たら、遅れが無くなるまで外して未配車に戻す
    // 手で積んだ届先がある車両は、遅れても外さずにお知らせだけ（手の判断を優先）。固定・一括などで遅れたときだけ外す
    const hasManual = idx.some(i => (S.dels[i].dec.by || "").startsWith("手動"));
    while (ev.late && idx.length && !hasManual) {
      let pick = null; ev.rows.forEach(w => { if (!w.late || (S.dels[w.s].dec.by || "").startsWith("手動")) return; const rest = idx.filter(i => i !== w.s); const o2 = rest.length ? routeOrder(v, rest) : []; const e2 = rest.length ? S.sol.evalRoute(o2, v.cap, vx(v)) : { late: 0, dist: 0 };
        const k = e2.late * 1e6 + e2.dist; if (!pick || k < pick.k) pick = { k, s: w.s, o2, e2, rest }; });
      if (!pick) break;   // 残っている遅れは手で積んだ届先：外さずに表示だけ
      const d = S.dels[pick.s], w = ev.rows.find(z => z.s === pick.s);
      d.dec = { who: "", by: "遅れ回避", note: `${v.driver}では${Solver.fmt(w.arrive)}着になり指定〜${Solver.fmt(d.we)}に間に合わないため外しました` }; d.kind = "";
      idx = pick.rest; ord = pick.o2; ev = pick.e2; }
    if (idx.length) S.routes[v.driver] = { v, order: ord, ev, manual: !!((S.day.orders || {})[v.driver] || []).length }; });
  S.lines.forEach(l => { const who = l.assign || (S.dels.find(d => d.dest === l.dest) || { dec: { who: "" } }).dec.who; l.who = who; const v = vehByDriver(who); l.car = v ? String(v.car ?? "") : ""; });
}

/* ---------- 配送順：手で決めた順（S.day.orders[ドライバー]＝届先名の並び）があればそれを使い、新しく入った届先は一番よい位置に差し込む ---------- */
function routeOrder(v, idx) {
  const man = (S.day.orders || {})[v.driver];
  if (!man || !man.length) return S.sol.order(idx, v.cap, vx(v));
  const pos = new Map(); idx.forEach(i => pos.set(S.dels[i].dest, i)); idx.forEach(i => { const b = baseDest(S.dels[i].dest); if (!pos.has(b)) pos.set(b, i); });
  let ord = man.map(n => pos.get(n)).filter(i => i != null); const used = new Set(ord);
  idx.filter(i => !used.has(i)).forEach(i => { let best = null; for (let p = 0; p <= ord.length; p++) { const ns = ord.slice(0, p).concat([i], ord.slice(p)); const e = S.sol.evalRoute(ns, v.cap, vx(v)); const k = e.late * 1e6 + (e.overTime ? 1e4 : 0) + e.dist; if (!best || k < best.k) best = { k, ns }; } ord = best.ns; });
  return ord;
}
async function setOrder(driver, dests) {
  if (S.day.confirmed) { toast("出荷確定済みの日は配車を変更できません", true); render(); return; }
  const v = ownVehicles().find(x => x.driver === driver); const r = S.routes[driver]; if (!v || !r) return;
  const ord = dests.map(n => (S.dels.find(d => d.dest === n) || {}).i).filter(i => i != null);
  const ev = S.sol.evalRoute(ord, v.cap, vx(v));
  let lateMsg = ""; if (ev.late > r.ev.late) { const w = ev.rows.find(w => w.late); const d = S.dels[w.s]; lateMsg = `⚠ その順番だと ${d.dest} が ${Solver.fmt(w.arrive)}着になり、指定〜${Solver.fmt(d.we)}に間に合いません（手動の順番で組みました）`; }
  S.day.orders = S.day.orders || {}; S.day.orders[driver] = ord.map(i => S.dels[i].dest);
  recompute(); render(); await saveDay();
  toast(lateMsg || `${driver} の配送順を変えました（${N(ev.dist, 0)}km・${Solver.fmt(ev.end)}帰着${ev.overTime ? "・帰着の上限を超えます" : ""}）`, !!(lateMsg || ev.overTime));
}
async function resetOrder(driver) { if (S.day.orders) delete S.day.orders[driver]; recompute(); render(); await saveDay(); toast(`${driver} の配送順を自動に戻しました`); }

/* ---------- 名寄せ：住所が同じ届先を1つの届先にまとめる（荷主・店名が違っても） ---------- */
function nayoseAddr(l) { const st = (S.ix._destOrig || S.ix.dest)[l.dest] || {}; return l.addr || st.text || ""; }
function applyNayose(lines) {
  if (!S.ix._destOrig) S.ix._destOrig = S.ix.dest;
  // データの納品先名に、店舗マスタ（配送先名）の店舗情報をひも付ける
  lines.forEach(l => { if (l.destM && l.destM !== l.dest && !S.ix._destOrig[l.dest] && S.ix._destOrig[l.destM]) S.ix._destOrig[l.dest] = S.ix._destOrig[l.destM]; });
  S.ix.dest = Object.assign({}, S.ix._destOrig);
  const cfg = S.cfg.nayose || {}; const groups = {};
  // 会社名（㈱・株式会社の前）：同じ住所でも会社ごとに分ける指定（split）のときに使う
  const comp = n => { const x = String(n || "").normalize("NFKC").replace(/\s/g, ""); const m = x.match(/^(.+?)(?:\(株\)|株式会社|\(有\)|有限会社)/) || x.match(/^株式会社(.+?)(?=\(|$)/); return (m ? m[1] : x.slice(0, 4)).replace(/株式会社/g, ""); };
  lines.forEach(l => { l.destOrig = l.dest; let k = Engine.addrKey(nayoseAddr(l), l.city); if (k && cfg[k] && cfg[k].split) k += "#" + comp(l.dest); if (k && cfg[k] && cfg[k].off) k += "#" + l.dest; l.nkey = k; if (!k) return; const g = groups[k] || (groups[k] = { key: k, names: new Map() }); g.names.set(l.dest, (g.names.get(l.dest) || 0) + l.qty); });
  const oi = n => { const l = lines.find(x => x.dest === n); return l ? S.cfg.owners.findIndex(o => o.name === l.owner) : 99; };
  S.nayose = Object.values(groups).filter(g => g.names.size > 1).map(g => { const names = [...g.names.keys()].sort((a, b) => g.names.get(b) - g.names.get(a) || oi(a) - oi(b) || a.localeCompare(b, "ja"));
    const c = cfg[g.key] || {}; const canon = c.name && names.includes(c.name) ? c.name : names[0]; return { key: g.key, names, canon, off: !!c.off }; });
  // 同じ住所でも届先は別々にする（配車条件「同じ住所の届先を1つにまとめる」が○のときだけまとめる）。納品時間は shareWindowsByAddress でそろえる
  const merge = /^(○|1|true|まとめる)$/.test(String((S.cfg.dispatch || {}).nayoseMerge ?? "").trim());
  if (!merge) S.nayose.forEach(g => { if (!(S.cfg.nayose || {})[g.key] || !(S.cfg.nayose || {})[g.key].name) g.off = true; });
  const map = {}; S.nayose.forEach(g => { if (g.off) return; g.names.forEach(n => { if (n !== g.canon) map[n] = g.canon; }); });
  lines.forEach(l => { if (map[l.dest]) l.dest = map[l.dest]; });
  // まとめた届先の店舗情報：位置は代表、納品時間は一番きびしい窓、固定ドライバーは最初に見つかったもの
  S.nayose.filter(g => !g.off).forEach(g => { const infos = g.names.map(n => S.ix._destOrig[n]).filter(Boolean); if (!infos.length) return;
    const base = Object.assign({}, S.ix._destOrig[g.canon] || infos[0]);
    if (base.lat == null) { const p = infos.find(x => x.lat != null); if (p) { base.lat = p.lat; base.lng = p.lng; } }
    const ws = infos.map(x => Solver.toMin(x.ws)).filter(x => x != null), we = infos.map(x => Solver.toMin(x.we)).filter(x => x != null);
    if (ws.length) base.ws = Solver.fmt(Math.max(...ws)); if (we.length) base.we = Solver.fmt(Math.min(...we));
    if (!base.fixed) base.fixed = (infos.find(x => x.fixed) || {}).fixed || "";
    S.ix.dest[g.canon] = base; });
  // メーカーごとに箱を分ける：届先名＋見えない印（荷主ごと）。店舗情報は元の届先名のものを使う
  lines.forEach(l => { const oi = Math.max(0, S.cfg.owners.findIndex(o => o.name === l.owner)); const k = l.dest + MK.repeat(oi + 1);
    if (!S.ix.dest[k] && S.ix.dest[l.dest]) S.ix.dest[k] = S.ix.dest[l.dest]; l.dest = k; });
}

/* 住所が同じ届先（帳合違い・名前違い）は同じ納品先：納品時間は同じ住所で分かっている一番きびしい時間帯にそろえる
   参照：その日の届先（店舗マスタ・納品先マップ）＋ 店舗マスタで同じ住所の別の店 */
function addrWindows() {
  if (S.ix._addrWin) return S.ix._addrWin; const m = {};
  (S.stores || []).forEach(s => { const ws = Solver.toMin(s[11]), we = Solver.toMin(s[12]); if (ws == null && we == null) return;
    const k = Engine.addrKey(String(s[7] || ""), String(s[8] || "")); if (!k) return; const x = m[k] || (m[k] = { ws: null, we: null, from: [] });
    if (ws != null && (x.ws == null || ws > x.ws)) x.ws = ws; if (we != null && (x.we == null || we < x.we)) x.we = we; x.from.push(Engine.t(s[3]) || Engine.t(s[2])); });
  return (S.ix._addrWin = m);
}
function shareWindowsByAddress() {
  const aw = addrWindows(); const by = {};
  S.dels.forEach(d => { const ls = S.lines.filter(l => l.dest === d.dest); d.nkey = (ls.find(l => l.nkey) || {}).nkey || "";
    if (!d.nkey) { const st = (S.ix._destOrig || S.ix.dest)[baseDest(d.dest)] || {}; d.nkey = Engine.addrKey(st.text || "", d.city); }
    if (d.nkey) (by[d.nkey] = by[d.nkey] || []).push(d); });
  // 名寄せでまとめた届先は、元の店名ごとに納品先マップのピンも探す（帳合ごとに別ピンのことがある）
  const extra = d => { const out = []; const origs = [...new Set(S.lines.filter(l => l.dest === d.dest).map(l => l.destOrig))].filter(n => n !== d.dest);
    origs.forEach(n => { const ls = S.lines.filter(l => l.destOrig === n); const pm = pinFor({ dest: n, owners: new Set(ls.map(l => l.owner)), area: d.area, city: d.city, _names: [n].concat(ls.map(l => l.storeName)) });
      if (pm.pin && (pm.pin.info.ws != null || pm.pin.info.we != null)) out.push({ ws: pm.pin.info.ws, we: pm.pin.info.we, n }); });
    // 同じ場所（20m以内）のピン
    if (d.lat != null && (d.q === "店舗" || d.q === "地図")) S.pins.forEach(p => { if (p === d.pin || p.lat == null || (p.info.ws == null && p.info.we == null)) return; if (Solver.hav(d, p) <= 0.02) out.push({ ws: p.info.ws, we: p.info.we, n: p.name }); });
    return out; };
  S.dels.forEach(d => { if (!d.nkey) { const ex = extra(d); if (ex.length) { (by["@" + d.i] = [d]); d._ex = ex; } } });
  Object.entries(by).forEach(([k, ds]) => { const src = ds.filter(d => d.ws != null || d.we != null).map(d => ({ ws: d.ws, we: d.we, n: d.dest })); const m = aw[k]; if (m) src.push({ ws: m.ws, we: m.we, n: m.from[0] });
    ds.forEach(d => (d._ex || extra(d)).forEach(x => src.push(x)));
    if (!src.length) return; const ws = src.map(x => x.ws).filter(x => x != null), we = src.map(x => x.we).filter(x => x != null);
    const W = { ws: ws.length ? Math.max(...ws) : null, we: we.length ? Math.min(...we) : null };
    ds.forEach(d => { if (d.ws === W.ws && d.we === W.we) return; const f = src.find(x => x.n !== d.dest && ((W.ws != null && x.ws === W.ws) || (W.we != null && x.we === W.we)));
      d.ws = W.ws; d.we = W.we; d.twShared = f ? f.n : "同じ住所の届先"; }); });
}

/* ---------- ファイル読込 ---------- */
function decodeText(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) return new TextDecoder("utf-8").decode(u8.subarray(3));
  try { return new TextDecoder("utf-8", { fatal: true }).decode(u8); } catch (e) { return new TextDecoder("shift_jis").decode(u8); }
}
function parseDelimited(text) {
  const sep = (text.split(/\r?\n/, 1)[0] || "").includes("\t") ? "\t" : ",";
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"' && f === "") q = true;
    else if (ch === sep) { row.push(f); f = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += ch; }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows;
}
async function readRows(file) {
  const buf = await file.arrayBuffer();
  if (/\.(xlsx|xlsm|xls)$/i.test(file.name)) {
    if (!window.XLSX) throw new Error("Excel読込の部品を読み込めませんでした。CSVで保存して取り込んでください。");
    const wb = XLSX.read(buf, { type: "array" }); const ws = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" }).map(r => r.map(x => String(x)));
  }
  return parseDelimited(decodeText(buf));
}
async function importFile(owner, file) {
  const o = S.cfg.owners.find(x => x.name === owner); if (!o) return;
  try {
    busy(true, owner + "：" + file.name + " を読み込み中");
    const rows = await readRows(file);
    const raw = Engine.parseOwner(o, rows, S.cfg.general);
    // 画面の日付＝配送日。データに配送日（着日・納品日）の列があれば、その配送日の日に入れる（複数日ならそれぞれへ）
    const groups = {}; raw.forEach(r => { const d = r.date || ""; (groups[d] = groups[d] || []).push(r); });
    const dates = Object.keys(groups).filter(Boolean).sort();
    if (groups[""] && dates.length) { dates.forEach(d => groups[d] = groups[d].concat(groups[""])); delete groups[""]; }
    const targets = dates.length ? dates : [S.date]; if (!dates.length) groups[S.date] = raw;
    const done = [], skipped = [];
    for (const d of targets) {
      if (d !== S.date) { S.date = d; await loadDay(); }
      if (S.day.confirmed) { skipped.push(d); continue; }
      let part = groups[d], fname = file.name;
      // 同じ日・同じ荷主に別のファイルを取り込み済みなら、追加か置き換えかを聞く（同じ行は重ねない）
      const prevF = (S.day.files || {})[owner]; const prev = S.raw[owner] || [];
      if (prev.length && prevF && prevF.name !== file.name && !String(prevF.name).split(" ＋ ").includes(file.name)) {
        const add = await ask(`${owner}の${shortDate(d)}配送には「${prevF.name}」（${prev.length}行）を取り込み済みです。\n「${file.name}」（${part.length}行）を追加しますか？\n（キャンセルすると、追加せずに中止します。置き換えるときは先に「取消」で消してください）`, "追加する");
        if (!add) { skipped.push(d); continue; }
        const seen = new Set(prev.map(r => JSON.stringify(packRaw(r)))); part = prev.concat(part.filter(r => !seen.has(JSON.stringify(packRaw(r)))));
        fname = prevF.name + " ＋ " + file.name;
      }
      S.raw[owner] = part;
      S.day.assign = (S.day.assign || []).filter(x => x[2]);   // 取り込み直したら自動配車の結果は消す（手で動かした分は残す）
      S.day.files = S.day.files || {}; S.day.files[owner] = { name: fname, at: new Date().toISOString(), n: part.length };
      if (S.db) { const oi = S.cfg.owners.indexOf(o); await DB.set("dayraw", S.date + "_" + oi, { date: S.date, owner, rows: part.map(packRaw) }); await saveDay(); }
      done.push([d, part.length]);
    }
    // 出荷データにロットと期限日があれば覚え、番地在庫の賞味期限も直す
    try { const pr = raw.filter(r => r.lot && r.lbbd).map(r => [String(r.item), r.lot, String(r.lbbd)]); if (pr.length && typeof learnLots === "function") await learnLots(owner, pr); } catch (e) {}
    if (done.length && S.date !== done[0][0]) { S.date = done[0][0]; await loadDay(); }
    recompute(); render();
    const md = d => d.slice(5).replace("-", "/");
    if (done.length) toast(`${owner}：配送日 ${done.map(([d, n]) => `${md(d)}（${n}行）`).join("・")} に取り込みました${skipped.length ? `。${skipped.map(md).join("・")} は取り込んでいません（出荷確定済み、または追加を中止）` : ""}`, !!skipped.length);
    else toast(`${skipped.map(md).join("・")} は取り込んでいません（出荷確定済み、または追加を中止）。`, true);
    if (!raw.length) toast(`${owner}：対象の行がありません。列の設定（マスタ・設定 → 荷主設定）を確認してください`, true);
  } catch (e) { toast(e.code ? dbErr(e) : (e.message || "読み込めませんでした"), true); } finally { busy(false); }
}
/* その日の取込の配送日（データの配送日の列から）。無ければ空 */
function delivDates() { const ds = new Set(); Object.values(S.raw || {}).forEach(rs => (rs || []).forEach(r => { if (r.date) ds.add(r.date); })); return [...ds].sort(); }
const shortDate = s => { const d = new Date(s + "T00:00:00"); return `${d.getMonth() + 1}/${d.getDate()}（${"日月火水木金土"[d.getDay()]}）`; };
function delivTitle() { return fmtDate(S.date) + " 配送"; }
function delivLabel() { const ds = delivDates(); return ds.length ? `配送 ${ds.map(shortDate).join("・")}` : ""; }
async function clearOwner(owner) {
  const o = S.cfg.owners.find(x => x.name === owner); if (!o) return;
  S.raw[owner] = []; if (S.day.files) delete S.day.files[owner];
  if (S.db) { try { await DB.del("dayraw", S.date + "_" + S.cfg.owners.indexOf(o)); await saveDay(); } catch (e) { toast(dbErr(e), true); } }
  recompute(); render();
}
function guessOwner(name) { const n = name.normalize("NFKC"); for (const o of S.cfg.owners) { const keys = [o.name].concat((o.fileKey || "").split(/[,、\s]+/).filter(Boolean)); if (keys.some(k => n.includes(k.normalize("NFKC")))) return o.name; } return null; }

/* ---------- 自動配車 ---------- */
async function autoDispatch() {
  if (S.day.confirmed) { toast("出荷確定済みの日は配車を変更できません", true); return; }
  S.day.assign = (S.day.assign || []).filter(a => a[2]);   // 自動分を消す
  recompute();
  const own = ownVehicles().filter(v => v.use !== false && v.cap > 0);
  if (!own.length) { toast("自動配車に使える自社便がありません（マスタ・設定 → 車両マスタ）", true); return; }
  const byDriver = {}; own.forEach(v => byDriver[v.driver] = v);
  const pinned = {}, free = [];
  S.dels.forEach(d => {
    if (d.dec.who && byDriver[d.dec.who]) (pinned[byDriver[d.dec.who].id] = pinned[byDriver[d.dec.who].id] || []).push(d.i);
    else if (!d.dec.who && (d.dec.by === "" || (d.dec.by === "遅れ回避" && !(S.ix.dest[d.dest] || {}).fixed))) free.push(d.i);
  });
  const res = S.sol.solve(own.map(v => ({ id: v.id, cap: v.cap, tons: vx(v) })), pinned, free);
  own.forEach(v => (res.routes[v.id] || []).forEach(i => { const d = S.dels[i]; if (d.dec.by === "") S.day.assign.push([d.dest, v.driver, 0]); else if (d.dec.by === "遅れ回避") { S.day.assign = S.day.assign.filter(x => x[0] !== d.dest); S.day.assign.push([d.dest, v.driver, 0]); } }));
  recompute(); render(); await saveDay();
  const left = S.dels.filter(d => !d.dec.who).length;
  toast(left ? `自動配車しました。未配車 ${left}件` : "自動配車しました");
}
async function setAssign(dest, val) {
  if (S.day.confirmed) { toast("出荷確定済みの日は配車を変更できません", true); render(); return; }
  if (val !== "__rule" && val !== "__none") { const d = S.dels.find(x => x.dest === dest); const c = d && canPlace(d, val); if (c && !c.ok) { toast(c.reason, true); render(); return; } if (c && c.warn) S._warn = "⚠ " + c.warn + "（手動で積みました）"; }
  S.day.assign = (S.day.assign || []).filter(a => a[0] !== dest);
  if (val === "__rule") {}             // 手動をやめる（固定・一括・自動に戻す）
  else if (val === "__none") S.day.assign.push([dest, "", 1]);
  else S.day.assign.push([dest, val, 1]);
  recompute(); render(); await saveDay();
  if (S._warn) { const w = S._warn; S._warn = ""; setTimeout(() => toast(w, true), 50); }
}

/* ---------- 出荷確定 ---------- */
const ACTF = ["dest", "area", "store", "item", "itemName", "unit", "qty", "saiU", "sai", "kanzan", "rank", "weight", "fee", "car", "who"];
async function confirmDay() {
  if (!S.lines.length) { toast("取込データがありません", true); return; }
  const un = S.dels.filter(d => !d.dec.who).length;
  let sh = 0; try { await loadLoc(true); sh = locOwners().length && LOC.locs.length ? dayAlloc().short.length : 0; } catch (e) {}
  if (!await ask(`${S.date} の出荷を確定しますか？` + (un ? `\n未配車が ${un}件 あります。` : "") + (sh ? `\n番地在庫が足りない行が ${sh}件 あります（あるだけ引きます）。` : ""), "出荷を確定")) return;
  try {
    busy(true, "出荷実績を保存中");
    for (let i = 0; i < S.cfg.owners.length; i++) { const o = S.cfg.owners[i]; const ls = S.lines.filter(l => l.owner === o.name);
      if (ls.length) await DB.set("actual", S.date + "_" + i, { date: S.date, month: S.date.slice(0, 7), owner: o.name, lines: ls.map(l => ACTF.map(k => k === "dest" && l.destOrig ? l.destOrig : typeof l[k] === "number" ? Math.round(l[k] * 1e4) / 1e4 : (l[k] ?? ""))) });
      else await DB.del("actual", S.date + "_" + i); }
    let al = { n: 0 }; try { al = await applyAlloc(); } catch (e) { toast("番地在庫の引き当てで問題が起きました：" + dbErr(e), true); }
    S.day.confirmed = true; S.day.confirmedAt = new Date().toISOString(); await saveDay();
    S.act = null; toast("出荷を確定しました（出荷実績・在庫の出庫に反映" + (al.n ? `・番地在庫から ${al.n}行を引きました` : "") + "）"); render();
  } catch (e) { toast(dbErr(e), true); } finally { busy(false); }
}
async function unconfirmDay() {
  if (!await ask(`${S.date} の出荷確定を取り消しますか？出荷実績からこの日の分を消します。`, "確定を取り消す")) return;
  try { busy(true, "取り消し中"); for (let i = 0; i < S.cfg.owners.length; i++) await DB.del("actual", S.date + "_" + i);
    try { await revertAlloc(); } catch (e) { toast("番地在庫を戻せませんでした：" + dbErr(e), true); }
    S.day.confirmed = false; delete S.day.confirmedAt; await saveDay(); S.act = null; toast("確定を取り消しました"); render(); }
  catch (e) { toast(dbErr(e), true); } finally { busy(false); }
}
let askRes; function ask(msg, okLabel) { return new Promise(res => { askRes = res; $("#askMsg").textContent = msg; $("#askOk").textContent = okLabel || "OK"; $("#ask").hidden = false; $("#askOk").focus(); }); }
function askDone(v) { $("#ask").hidden = true; if (askRes) { askRes(v); askRes = null; } }

/* ---------- 実績・在庫・請求 ---------- */
async function loadMonth(m) {
  if (!S.db) { S.act = { month: m, docs: [] }; S.inv = null; S.bill = null; return; }
  if (!S.act || S.act.month !== m) S.act = { month: m, docs: await DB.where("actual", "month", m) };
  if (!S.inv || S.inv.month !== m) S.inv = { month: m, data: (await DB.get("inv", m)) || { owners: {} } };
  if (!S.bill || S.bill.month !== m) S.bill = { month: m, data: (await DB.get("bill", m)) || { owners: {} } };
}
function actualRows() { const out = []; (S.act ? S.act.docs : []).forEach(d => (d.lines || []).forEach(a => { const o = { date: d.date, owner: d.owner }; ACTF.forEach((k, i) => o[k] = a[i]); out.push(o); })); return out; }
function dailyByOwner() { const m = {}; actualRows().forEach(r => { const k = r.date + "|" + r.owner; const x = m[k] || (m[k] = { qty: 0, sai: 0, weight: 0, fee: 0 }); x.qty += +r.qty || 0; x.sai += +r.sai || 0; x.weight += +r.weight || 0; x.fee += +r.fee || 0; }); return m; }
function invCalc(owner) {
  const m = S.inv.month, nd = monthDays(m), od = (S.inv.data.owners || {})[owner] || { prev: {}, days: {} };
  const daily = dailyByOwner(); const rows = []; let stock = Engine.num(od.prev && od.prev.cs); let lastPl = od.prev && od.prev.pl !== "" && od.prev.pl != null ? Engine.num(od.prev.pl) : null;
  for (let d = 1; d <= nd; d++) {
    const date = m + "-" + String(d).padStart(2, "0"); const e = (od.days || {})[d] || {};
    const autoOut = (daily[date + "|" + owner] || {}).qty || 0;
    const out = e.out !== undefined && e.out !== "" && e.out !== null ? Engine.num(e.out) : autoOut;
    const inn = Engine.num(e.in); stock = stock + inn - out;
    if (e.pl !== undefined && e.pl !== "" && e.pl !== null) lastPl = Engine.num(e.pl);
    rows.push({ d, date, in: e.in ?? "", out, outOver: e.out !== undefined && e.out !== "" && e.out !== null, autoOut, stock, pl: e.pl ?? "" });
  }
  const sumIn = rows.reduce((a, r) => a + Engine.num(r.in), 0), sumOut = rows.reduce((a, r) => a + r.out, 0);
  const prevCs = Engine.num(od.prev && od.prev.cs);
  const st = d => d === 0 ? prevCs : rows[d - 1].stock;
  const sumInR = (a, b) => rows.slice(a - 1, b).reduce((x, r) => x + Engine.num(r.in), 0);
  const three = (st(0) + sumInR(1, 10)) + (st(10) + sumInR(11, 20)) + (st(20) + sumInR(21, nd));
  return { rows, prev: od.prev || {}, sumIn, sumOut, endStock: rows.length ? rows[rows.length - 1].stock : prevCs, lastPl: lastPl ?? 0, three };
}
function billCalc() {
  const g = S.cfg.general; const daily = actualRows();
  return S.cfg.owners.map(o => {
    const ic = invCalc(o.name); const b = (S.bill.data.owners || {})[o.name] || {};
    const mode = o.storeMode; let qty = 0, unit = "";
    if (mode === "3期制") { qty = ic.three; unit = "ｹｰｽ(3期計)"; } else if (mode === "月末ケース") { qty = ic.endStock; unit = "ｹｰｽ"; } else if (mode === "月末PL") { qty = ic.lastPl; unit = "PL"; } else if (mode === "固定") { qty = Engine.num(o.fixedQty); unit = "坪"; }
    const storeFee = Math.round(qty * Engine.num(o.storePrice));
    const inFee = Math.round(ic.sumIn * Engine.num(o.inFee)), outFee = Math.round(ic.sumOut * Engine.num(o.outFee));
    const rows = daily.filter(r => r.owner === o.name);
    const sai = rows.reduce((a, r) => a + (+r.sai || 0), 0), deliv = rows.reduce((a, r) => a + (+r.fee || 0), 0);
    const fixed = Engine.num(o.fixedFee); const trunkN = b.trunkN ?? (o.trunkPrice ? "" : ""); const trunk = Engine.num(trunkN) * Engine.num(o.trunkPrice);
    const other = Engine.num(b.other);
    const sub = storeFee + inFee + outFee + deliv + fixed + trunk + other; const tax = Math.floor(sub * Engine.num(g.tax));
    return { o, mode, qty, unit, storeFee, inQty: ic.sumIn, inFee, outQty: ic.sumOut, outFee, sai, deliv, fixed, trunkN, trunk, other, otherNote: b.otherNote || "", sub, tax, total: sub + tax };
  });
}
let saveT = {}; function saveLater(col, id, getData) { clearTimeout(saveT[col + id]); saveT[col + id] = setTimeout(async () => { try { await DB.set(col, id, getData()); } catch (e) { toast(dbErr(e), true); } }, 700); }

/* ---------- Excel書き出し ---------- */
async function saveXlsx(filename, sheets) {
  if (!window.XLSX) { toast("Excel書き出しの部品を読み込めませんでした", true); return; }
  if (!S.dl) { toast("この画面ではファイルを保存できません", true); return; }
  const wb = XLSX.utils.book_new();
  sheets.forEach(s => { const ws = XLSX.utils.aoa_to_sheet(s.rows.map(r => (r || []).map(c => typeof c === "string" ? baseDest(c) : c))); if (s.cols) ws["!cols"] = s.cols.map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31)); });
  const data = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  try { await S.dl.save({ filename, data: new Uint8Array(data) }); toast("保存しました"); } catch (e) { if (e && e.code !== "declined") toast("保存できませんでした", true); }
}

/* ---------- マスタをExcel（SYS）から読み込む ---------- */
async function importMastersFromExcel(file) {
  if (!window.XLSX) { toast("Excel読込の部品を読み込めませんでした", true); return; }
  busy(true, "Excelを読み込み中");
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const sh = n => { const ws = wb.Sheets[n]; return ws ? XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" }) : null; };
    const val = x => x instanceof Date ? (x.getHours() || x.getMinutes() ? String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0") : isoDate(x)) : (x === null || x === undefined ? "" : x);
    const tm = x => { if (x instanceof Date) return String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0"); if (typeof x === "number" && x < 1 && x > 0) return Solver.fmt(x * 1440); return val(x); };
    const C = s => XLSX.utils.decode_col(s);
    const set = sh("設定"), sm = sh("店舗マスタ"), pm = sh("商品マスタ"), vm = sh("車両マスタ");
    if (!set || !sm || !pm || !vm) throw new Error("「設定」「店舗マスタ」「商品マスタ」「車両マスタ」のシートが見つかりません。在庫・配車・請求SYSのExcelを選んでください。");
    const cfg = clone(S.cfg) || emptyConfig();
    const r1 = i => set[i - 1] || [];
    cfg.general = Object.assign(cfg.general || {}, { saiMm3: val(r1(6)[1]) || 27800000, kanzanSai: val(r1(7)[1]) || 1.72, tax: val(r1(8)[1]) ?? 0.1, issuer: val(r1(9)[1]), issuerAddr: val(r1(10)[1]) });
    const ow = [];
    for (let r = 14; r <= 17; r++) { const row = r1(r); const g = c => val(row[C(c)]); if (!g("A")) continue;
      const prev = (S.cfg.owners || []).find(x => x.name === g("A")) || {};
      const col = { store: g("N"), storeName: g("O"), item: g("P"), qty: g("Q"), start: g("R"), filter: g("T"), filterVal: g("U"), kanzan: g("W"), weight: g("X"), filter2: g("AB"), filterVal2: g("AC"), vendor: g("AE"), storeName2: g("AF"), dims: g("AH"), itemName: g("AI") };
      Object.keys(col).forEach(k => { if (col[k] === "") delete col[k]; });
      ow.push({ name: g("A"), unit: g("B"), storeMode: g("C"), storePrice: g("D"), fixedQty: g("E"), inFee: g("F"), outFee: g("G"), deliv: g("H"), delivPrice: g("I"), trunkPrice: g("J"), fixedName: g("K"), fixedFee: g("L"), billTo: g("S"), col, estSaiPerKg: g("V"), saiMm3: g("Y"), deemSai: g("Z"), deemKg: g("AA"), storePad: g("AD"), itemPad: g("AG"), fileKey: prev.fileKey || "", tariffSplitKg: prev.tariffSplitKg ?? "", tariffMult: prev.tariffMult ?? "", col: Object.assign({}, col, prev.col && prev.col.district ? { district: prev.col.district } : {}, prev.col && prev.col.addr ? { pref: prev.col.pref, addr: prev.col.addr, addr2: prev.col.addr2 } : {}) }); }
    if (ow.length) cfg.owners = ow;
    cfg.vtypes = []; cfg.areaPrice = [];
    for (let r = 22; r <= 29; r++) { const row = r1(r); if (row[0]) cfg.vtypes.push({ type: val(row[0]), kanzan: val(row[1]), maxSai: val(row[1]) === "" ? val(row[2]) : "" }); if (row[7]) cfg.areaPrice.push({ area: val(row[7]), price: val(row[8]) }); }
    const rk = sh("ランク単価表"); if (rk) { const regs = (rk[3] || []).slice(3, 11).filter(x => x !== ""); cfg.rankRegions = regs; cfg.ranks = [];
      for (let r = 4; r < 12; r++) { const row = rk[r] || []; if (!row[0]) continue; const pr = {}; regs.forEach((g, i) => pr[g] = val(row[3 + i])); cfg.ranks.push({ rank: val(row[0]), min: val(row[1]), prices: pr }); } }
    cfg.vehicles = []; for (let r = 4; r < 54; r++) { const row = vm[r] || []; if (!row[3]) continue; const prev = (S.cfg.vehicles || []).find(x => x.driver === val(row[3])) || {};
      cfg.vehicles.push({ car: val(row[0]), type: val(row[1]), company: val(row[2]), driver: val(row[3]), maxSai: "", note: val(row[5]), trunkNo: val(row[6]), use: String(val(row[7])).trim() === "×" ? false : (prev.use ?? true) }); }
    const ga = sh("業者割当"); if (ga) { cfg.vendors = []; for (let r = 4; r < 54; r++) { const row = ga[r] || []; if (!row[0]) continue; cfg.vendors.push({ owner: val(row[0]), code: String(val(row[1])), name: val(row[2]), assign: val(row[3]), charge: val(row[4]) }); } }
    const kb = sh("幹線一括"); if (kb) { cfg.trunkRules = []; for (let r = 4; r < 54; r++) { const row = kb[r] || []; if (!row[0]) continue; cfg.trunkRules.push({ owner: "", name: "", area: val(row[0]), city: val(row[1]), trunk: val(row[2]) }); } cfg.trunkRules = cfg.trunkRules.concat((S.cfg.trunkRules || []).filter(r => r.owner || r.name)); }
    const stores = []; for (let r = 4; r < sm.length; r++) { const x = sm[r] || []; if (!x[0] || x[0] === "荷主") continue;
      stores.push([val(x[0]), String(val(x[1])), val(x[2]), val(x[3]), val(x[4]), val(x[5]), val(x[6]), val(x[7]), val(x[9]), val(x[10]), val(x[11]), tm(x[12]), tm(x[13]), val(x[14])]); }
    const prods = []; for (let r = 4; r < pm.length; r++) { const x = pm[r] || []; if (!x[0] || x[0] === "荷主") continue;
      prods.push([val(x[0]), String(val(x[1])), val(x[2]), val(x[3]), val(x[4]), val(x[5]), val(x[6]), val(x[7]), val(x[8]), val(x[9]), val(x[10]), val(x[11]), val(x[16])]); }
    busy(false);
    if (!await ask(`次の内容でマスタを置き換えます。\n店舗 ${stores.length}件・商品 ${prods.length}件・車両 ${cfg.vehicles.length}台・業者割当 ${cfg.vendors.length}件・幹線一括 ${cfg.trunkRules.length}件\n（タリフ表・地区コード距離表・配車条件・位置の表・取込ファイル名の設定はそのまま）`, "置き換える")) return;
    busy(true, "マスタを保存中");
    await saveChunks("stores", stores, 600); await saveChunks("products", prods, 500);
    S.cfg = cfg; await saveConfig(); S.stores = stores; S.products = prods; buildIx(); recompute();
    toast("マスタを読み込みました"); render();
  } catch (e) { toast(e.code ? dbErr(e) : (e.message || "読み込めませんでした"), true); } finally { busy(false); }
}

/* ---------- タリフ表（下限マスタ）を読み込む ---------- */
async function importTariffExcel(file) {
  if (!window.XLSX) { toast("Excel読込の部品を読み込めませんでした", true); return; }
  busy(true, "タリフ表を読み込み中");
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const names = wb.SheetNames.filter(n => /下限マスタ/.test(n));
    if (!names.length) throw new Error("「○○％下限マスタ」のシートが見つかりません。");
    busy(false);
    const pick = await choose("どのタリフ表を使いますか？", names, names.find(n => /95/.test(n)) || names[0]); if (!pick) return;
    busy(true, "タリフ表を保存中");
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[pick], { header: 1, raw: true, defval: "" });
    const dLo = [], dHi = []; for (let c = 3; c < (rows[1] || []).length; c++) { const lo = Number(rows[1][c]), hi = Number(rows[2][c]); if (!(lo > 0) || !(hi > 0)) break; dLo.push(lo); dHi.push(hi); }
    const wLo = [], wHi = [], v = [];
    for (let r = 3; r < rows.length; r++) { const x = rows[r] || []; const lo = Number(x[1]), hi = Number(x[2]); if (!(lo > 0) || !(hi > 0)) break; wLo.push(lo); wHi.push(hi); v.push(x.slice(3, 3 + dLo.length).map(y => Math.round((Number(y) || 0) * 1e4) / 1e4)); }
    if (!dLo.length || !wLo.length) throw new Error("表の形が読み取れませんでした（2行目＝距離、B・C列＝重量の形のシートを選んでください）。");
    const tf = { name: pick.trim(), dLo, dHi, wLo, wHi, v };
    await saveChunks("tariff", v, 500, { name: tf.name, dLo, dHi, wLo, wHi });
    S.tariff = tf; recompute(); toast(`${tf.name}（${wLo.length}行×${dLo.length}列）を読み込みました`); render();
  } catch (e) { toast(e.code ? dbErr(e) : (e.message || "読み込めませんでした"), true); } finally { busy(false); }
}
let chooseRes; function choose(msg, opts, def) { return new Promise(res => { chooseRes = res; $("#askMsg").innerHTML = esc(msg) + `<select id="askSel" style="display:block;margin-top:10px;width:100%">${opts.map(o => `<option${o === def ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`; $("#askOk").textContent = "読み込む"; $("#ask").hidden = false; askRes = ok => { const v = ok ? $("#askSel").value : null; $("#askMsg").textContent = ""; chooseRes(v); }; }); }
/* 地区コード：取込に出てきて距離表に無いもの */
function unregDistricts(rows) {
  const have = new Set((rows || S.cfg.districts || []).map(d => Engine.t(d[0]))); const out = new Map();
  const dpt = { lat: +S.cfg.dispatch.depotLat, lng: +S.cfg.dispatch.depotLng }, rf = Engine.num(S.cfg.dispatch.road) || 1.3;
  S.lines.forEach(l => { if (!l.district || have.has(l.district) || out.has(l.district)) return; const ad = Engine.parseAddr(l.addr || "");
    const p = placeOf(ad.area || l.area, ad.city || l.city, l.addr); const km = p && p.q === "市区町村" ? Math.round(Solver.hav(dpt, p) * rf * 10) / 10 : "";
    out.set(l.district, [l.district, ad.area || l.area, ad.city || l.city, km, km ? `推定：市役所付近まで直線×${rf}（要確認）` : "距離を入力してください"]); });
  return [...out.values()];
}

/* ---------- 納品先マップ（マイマップのKML）を読み込む ---------- */
async function importPinsKml(file) {
  try {
    busy(true, "マイマップを読み込み中");
    const xml = new DOMParser().parseFromString(decodeText(await file.arrayBuffer()), "application/xml");
    if (xml.querySelector("parsererror")) throw new Error("KMLとして読めませんでした。「.KMZ ではなく .KML にエクスポート」にチェックして書き出したファイルを選んでください。");
    const txt = el => el ? el.textContent : "";
    const clean = s => String(s || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/[\s　]+/g, " ").trim();
    const rows = [];
    xml.querySelectorAll("Placemark").forEach(pm => {
      const folder = pm.closest("Folder"); const layer = folder ? clean(txt(folder.querySelector(":scope > name"))) : "";
      const c = clean(txt(pm.querySelector("Point coordinates"))).split(/[,\s]+/); if (c.length < 2) return;
      rows.push([layer, clean(txt(pm.querySelector(":scope > name"))), clean(txt(pm.querySelector(":scope > description"))), +c[0], +c[1]]); });
    if (!rows.length) throw new Error("ピンが見つかりませんでした。");
    const name = clean(txt(xml.querySelector("Document > name"))) || file.name;
    const doc = { rows, source: name, url: (S.pinsInfo || {}).url || "", at: new Date().toISOString() };
    await DB.set("master", "pins-0", doc);
    S.pinsRaw = rows; S.pins = Pins.prepare(rows); S.pinsInfo = doc; S.pinCache = {}; recompute(); toast(`${name}：${rows.length}件のピンを読み込みました`); render();
  } catch (e) { toast(e.code ? dbErr(e) : (e.message || "読み込めませんでした"), true); } finally { busy(false); }
}

