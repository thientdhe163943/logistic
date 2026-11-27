/* ===== 番地在庫（ロケーション管理）・引き当て・ピッキング ===== */
// 番地マスタ rows: [番地, エリア, 種類("PL"|"端数"), 容量PL, 順番, 備考]
// 在庫ロット rows: [lotId, 商品CD, 番地, ケース, 賞味期限(YYYY-MM-DD), 入庫日]
const LOC = { loaded: false, locs: [], stock: {}, ver: 0 };
const locOwners = () => (S.cfg.locOwners || S.cfg.owners.map(o => o.name).filter(n => n !== "サンヨー"));
const ownerIdx = name => S.cfg.owners.findIndex(o => o.name === name);
const lotId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const todayIso = () => isoDate(new Date());
let inFileOwner = "";
let lsub = "pick", locQ = "", locOwner = "", inRows = [], stockEdit = {}, locEdit = null;

async function loadLoc(force) {
  if (!S.db || (LOC.loaded && !force)) return;
  const m = await DB.get("master", "locs-0"); LOC.locs = m ? m.rows || [] : [];
  LOC.stock = {};
  for (const o of locOwners()) { const i = ownerIdx(o); if (i < 0) continue; const d = await DB.get("stock", "o" + i); LOC.stock[o] = d ? d.rows || [] : []; }
  LOC.loaded = true;
}
/* ロットは英字を含み、商品ごとに付け方が違うので、ロットから賞味期限は推定しない。
   出荷データ（ロット・期限日）などで分かった「商品＋ロット → 賞味期限」を覚えておき、それを使う */
const lotKey = v => String(v ?? "").normalize("NFKC").replace(/\s/g, "").toUpperCase();
const LOTB = {};   // owner → { "商品|ロット": 賞味期限 }
async function loadLotB(owner) { if (LOTB[owner]) return LOTB[owner]; let d = null; try { d = S.db ? await DB.get("lotbbd", "o" + ownerIdx(owner)) : null; } catch (e) {} return (LOTB[owner] = (d && d.m) || {}); }
function bbdFor(owner, item, lot) { const k = String(item) + "|" + lotKey(lot); if (!lotKey(lot)) return ""; return ((LOTB[owner] || {})[k]) || ""; }
/* 分かった賞味期限を覚え、番地在庫の同じ商品・ロットの賞味期限も直す */
async function learnLots(owner, pairs) {
  const m = await loadLotB(owner); let nNew = 0; pairs.forEach(([item, lot, b]) => { const k = String(item) + "|" + lotKey(lot); if (!lotKey(lot) || !/^\d{4}-\d{2}-\d{2}$/.test(b || "")) return; if (m[k] !== b) { m[k] = b; nNew++; } });
  if (nNew && S.db) await DB.set("lotbbd", "o" + ownerIdx(owner), { owner, m, at: new Date().toISOString() });
  let fixed = 0; if (locOwners().includes(owner)) { await loadLoc(); (LOC.stock[owner] || []).forEach(r => { const b = bbdFor(owner, r[1], r[6]); if (b && r[4] !== b) { r[4] = b; fixed++; } }); if (fixed) await saveStock(owner); }
  return { nNew, fixed };
}
async function saveStock(owner) { const i = ownerIdx(owner); await DB.set("stock", "o" + i, { owner, rows: LOC.stock[owner] || [], at: new Date().toISOString() }); }
async function logMoves(rows) { if (!rows.length) return; const id = todayIso(); const d = (await DB.get("moves", id)) || { date: id, rows: [] }; d.rows = (d.rows || []).concat(rows); await DB.set("moves", id, d); }
const locMap = () => { const m = {}; LOC.locs.forEach((r, i) => m[String(r[0])] = { code: String(r[0]), zone: r[1] || "", type: r[2] === "端数" ? "端数" : "PL", cap: Engine.num(r[3]) || 1, seq: Engine.num(r[4]) || (i + 1), note: r[5] || "" }); return m; };
const prodOf = (owner, item) => S.ix.prodIdx[owner + "_" + item];
const plOf = (owner, item) => { const p = prodOf(owner, item); return p ? Engine.num(p[11]) : 0; };
const nameOf = (owner, item) => { const p = prodOf(owner, item); return p ? Engine.t(p[2]) : ""; };
function normItem(owner, v) { const o = S.ix.owners[owner] || {}; return Engine.normCode(v, Engine.num(o.itemPad)); }

/* 引き当て：賞味期限の古い順。PL単位はPL番地から、端数は端数棚から（足りなければPLを崩す） */
function allocate(lines, stock, lm) {
  const pool = {}; Object.entries(stock).forEach(([o, rows]) => pool[o] = rows.map(r => ({ id: r[0], item: String(r[1]), loc: String(r[2]), rem: Engine.num(r[3]), bbd: r[4] || "", inD: r[5] || "", lotNo: lotKey(r[6]) })));
  const picks = [], short = [], lotWarn = [];
  const ord = (a, b) => (a.bbd && b.bbd ? a.bbd.localeCompare(b.bbd) : 0) || (a.inD || "").localeCompare(b.inD || "") || ((lm[a.loc] || {}).seq || 0) - ((lm[b.loc] || {}).seq || 0);
  lines.forEach((l, li) => {
    if (!pool[l.owner] || l.total || !(l.qty > 0)) return;
    const lots = pool[l.owner].filter(x => x.item === l.item && x.rem > 0).sort(ord);
    const typ = x => (lm[x.loc] || {}).type || "PL";
    const take = (cands, need, kind) => { for (const x of cands) { if (need <= 0) break; if (x.rem <= 0) continue; const q = Math.min(x.rem, need); x.rem -= q; need -= q;
      picks.push({ li, owner: l.owner, item: l.item, name: l.itemName, loc: x.loc, qty: q, bbd: x.bbd, inD: x.inD, lot: x.id, lotNo: x.lotNo, kind: x.loc || kind !== "PL崩し" ? kind : "端数", who: l.who || "", dest: l.dest }); } return need; };
    let need = l.qty;
    // 出荷データにロットの指定があれば、まずそのロットから（賞味期限の順より優先）
    const want = lotKey(l.lot);
    if (want) { const ml = lots.filter(x => x.lotNo === want); need = take(ml, need, "指定ロット"); if (need > 0) lotWarn.push({ owner: l.owner, item: l.item, name: l.itemName, lot: want, qty: need, who: l.who || "", dest: l.dest }); }
    const pk0 = picks.length;
    const pl = plOf(l.owner, l.item);
    if (pl > 0) {
      const full = Math.floor(need / pl) * pl, frac = need - full;
      let left = take(lots.filter(x => typ(x) === "PL"), full, "PL");
      left = take(lots.filter(x => typ(x) === "端数"), left, "端数");
      let lf = take(lots.filter(x => typ(x) === "端数"), frac, "端数");
      lf = take(lots.filter(x => typ(x) === "PL"), lf, "PL崩し");
      need = left + lf;
    } else {
      need = take(lots.filter(x => typ(x) === "端数"), need < 1e9 ? need : 0, "端数");
      need = take(lots.filter(x => typ(x) === "PL"), need, "PL");
    }
    if (want) for (let k = pk0; k < picks.length; k++) picks[k].kind = "ロット違い";   // 指定ロットが足りず別ロットから引いた分
    if (need > 0) short.push({ li, owner: l.owner, item: l.item, name: l.itemName, qty: need, who: l.who || "", dest: l.dest });
  });
  return { picks, short, lotWarn };
}
function dayAlloc() { const own = new Set(locOwners()); return allocate(S.lines.filter(l => own.has(l.owner)), LOC.stock, locMap()); }

/* 出荷確定時：在庫から引く／取消時：戻す */
/* 大塚の在庫表（PDF）は「出力日時」までの出荷・入荷を含む。配送日が出力日以前の出荷は、在庫表の在庫にもう引かれている */
const ZRC = {};
async function zrPrinted(owner) { if (ZRC[owner] !== undefined) return ZRC[owner]; let d = null; try { d = await DB.get("zairep", "o" + ownerIdx(owner)); } catch (e) {} return (ZRC[owner] = d && d.meta && d.meta.printed ? String(d.meta.printed) : ""); }
/* 入庫がすでに在庫表に入っているか：入庫日が出力日より前なら入っている。出力日と同じ日は、在庫表の「入庫」に同じロットが同じケース以上あるときだけ入っている（出力後に届いた分は入っていない） */
async function zrInMap(owner) { const zr = await DB.get("zairep", "o" + ownerIdx(owner)); const m = {}; ((zr && zr.items) || []).forEach(it => (it.lots || []).forEach(l => { const k = (it.item || resolveItem(owner, it.code)) + "|" + lotKey(l.lot); m[k] = (m[k] || 0) + Engine.num(l.in); })); return m; }
function zrHasIn(pd, zin, item, lot, qty, date) { if (!pd || !date) return false; if (date < pd) return true; if (date > pd) return false; const k = item + "|" + lotKey(lot); if (lot && zin[k] >= qty) { zin[k] -= qty; return true; } return false; }
async function zrCovers(owner, date) { const p = await zrPrinted(owner); return !!p && !!date && date <= p.slice(0, 10).replace(/\//g, "-"); }
async function applyAlloc() {
  if (!S.db || !locOwners().length) return { n: 0, short: 0 };
  await loadLoc(true);
  if (!LOC.locs.length && !Object.values(LOC.stock).some(r => r.length)) return { n: 0, short: 0 };
  const { picks, short } = dayAlloc(); const byOwner = {};
  const cov = {}; for (const o of new Set(picks.map(p => p.owner))) cov[o] = await zrCovers(o, S.date);
  picks.forEach(p => { if (cov[p.owner]) return; const rows = LOC.stock[p.owner]; const r = rows.find(x => x[0] === p.lot); if (r) r[3] = Math.round((Engine.num(r[3]) - p.qty) * 1e4) / 1e4; byOwner[p.owner] = 1; });
  for (const o of Object.keys(byOwner)) { LOC.stock[o] = LOC.stock[o].filter(r => Engine.num(r[3]) > 0); await saveStock(o); }
  const ts = new Date().toISOString();
  await logMoves(picks.map(p => cov[p.owner] ? [ts, "出庫（在庫表に反映済み）", p.owner, p.item, p.loc, 0, p.bbd, S.date + " " + (p.who || "未配車") + " " + p.dest + " " + N(p.qty) + "ケース"] : [ts, "出庫", p.owner, p.item, p.loc, -p.qty, p.bbd, S.date + " " + (p.who || "未配車") + " " + p.dest]));
  S.day.alloc = picks.map(p => [p.owner, p.item, p.loc, p.qty, p.bbd, p.inD, p.lot, p.kind, p.who, p.dest, p.lotNo || "", cov[p.owner] ? "済" : ""]);
  S.day.allocShort = short.map(s => [s.owner, s.item, s.qty, s.who, s.dest]);
  return { n: picks.length, short: short.length };
}
async function revertAlloc() {
  const A = S.day.alloc || []; if (!A.length) return;
  await loadLoc(true); const touched = {};
  A.forEach(([owner, item, loc, qty, bbd, inD, lot, kind, who, dest, lotNo, done]) => { if (done === "済") return; const rows = LOC.stock[owner] || (LOC.stock[owner] = []); const r = rows.find(x => x[0] === lot);
    if (r) r[3] = Engine.num(r[3]) + qty; else rows.push([lot, item, loc, qty, bbd, inD, lotNo || ""]); touched[owner] = 1; });
  for (const o of Object.keys(touched)) await saveStock(o);
  const ts = new Date().toISOString(); await logMoves(A.filter(a => a[11] !== "済").map(a => [ts, "出庫取消", a[0], a[1], a[2], a[3], a[4], S.date]));
  delete S.day.alloc; delete S.day.allocShort;
}

/* ---------- 画面 ---------- */
function vLoc() {
  if (!S.db) return `<section class="panel empty"><p>保存機能につながっていないため使えません。</p></section>`;
  if (!LOC.loaded) { loadLoc().then(render).catch(e => toast(dbErr(e), true)); return loading(); }
  const subs = [["pick", "ピッキング（引き当て）"], ["stock", "番地在庫"], ["hist", "商品の入出庫履歴"], ["in", "入庫・棚卸"], ["map", "レイアウト"], ["locs", "番地マスタ"]];
  const nav = `<nav class="subtabs">${subs.map(([k, l]) => `<button data-lsub="${k}" aria-current="${k === lsub ? "page" : "false"}">${l}</button>`).join("")}</nav>`;
  const body = { pick: vPick, stock: vStock, hist: vHist, in: vIn, map: vMap, locs: vLocs }[lsub]();
  return `<section class="intro"><h1>番地在庫</h1><p>対象：${esc(locOwners().join("・"))}。出荷は賞味期限の古い順に引き当て、PL単位はPL番地から、端数は端数棚から出します（端数棚に無ければPLを崩します）。出荷確定で在庫から引きます。</p></section>${nav}${body}`;
}
function vPick() {
  if (!S.lines.length) return `<section class="panel empty"><h2>${fmtDate(S.date)}の取込データがありません</h2><button class="primary" data-go="import">取込へ</button></section>`;
  const lm = locMap(); const conf = S.day.confirmed;
  let picks, short, lotWarn = [];
  if (conf && S.day.alloc) { picks = S.day.alloc.map(a => ({ owner: a[0], item: a[1], loc: a[2], qty: a[3], bbd: a[4], kind: a[7], who: a[8], dest: a[9], name: nameOf(a[0], a[1]) })); short = (S.day.allocShort || []).map(s => ({ owner: s[0], item: s[1], qty: s[2], who: s[3], dest: s[4], name: nameOf(s[0], s[1]) })); }
  else ({ picks, short, lotWarn } = dayAlloc());
  const seq = p => (lm[p.loc] || {}).seq ?? 1e9;
  const groups = {}; picks.forEach(p => (groups[p.who || ""] = groups[p.who || ""] || []).push(p));
  const whoList = Object.keys(groups).sort((a, b) => (!a) - (!b) || a.localeCompare(b, "ja"));
  const sum = picks.reduce((a, p) => a + p.qty, 0);
  const tot = {}; picks.forEach(p => { const k = p.loc + "|" + p.owner + "|" + p.item + "|" + p.bbd + "|" + (p.lotNo || ""); const x = tot[k] || (tot[k] = { ...p, qty: 0 }); x.qty += p.qty; });
  const tbl = (rows, showDest) => `<div class="tw"><table class="tbl"><thead><tr><th>番地</th><th>区分</th><th>荷主</th><th>商品CD</th><th>商品名</th><th class="r">ケース</th><th>ロット</th><th>賞味期限</th>${showDest ? "<th>届先</th>" : ""}</tr></thead><tbody>
    ${rows.sort((a, b) => seq(a) - seq(b) || a.loc.localeCompare(b.loc)).map(p => `<tr><td class="mono b">${p.loc ? esc(p.loc) : '<span class="pill p-warn">未割付</span>'}</td><td>${p.kind === "指定ロット" ? '<span class="pill p-ok">指定ロット</span>' : p.kind === "ロット違い" ? '<span class="pill p-bad">ロット違い</span>' : p.kind === "PL崩し" ? '<span class="pill p-warn">PL崩し</span>' : p.kind === "端数" ? '<span class="pill p-ok">端数</span>' : '<span class="pill">PL</span>'}</td><td><span class="otag" style="--oc:${ownerColor(p.owner)}">${esc(p.owner)}</span></td><td class="mono">${esc(p.item)}</td><td>${esc(p.name)}</td><td class="r mono b">${N(p.qty)}</td><td class="mono">${esc(p.lotNo || "")}</td><td class="mono">${esc(p.bbd || "")}</td>${showDest ? `<td class="meta">${esc(p.dest)}</td>` : ""}</tr>`).join("")}</tbody></table></div>`;
  return `<div class="row-between"><p class="meta">${fmtDate(S.date)}・${conf ? "出荷確定済み（引いた番地）" : "まだ在庫から引いていません（確定すると引きます）"}</p><div class="btns"><button data-act="xlsPick">ピッキングリストをExcelで保存</button></div></div>
    <div class="tiles">${tile("引き当て", `${N(picks.length)}<small>行 ${N(sum)}ケース</small>`)}${tile("在庫不足", `${short.length}<small>行 ${N(short.reduce((a, s) => a + s.qty, 0))}ケース</small>`, short.length > 0)}${tile("PL崩し", `${picks.filter(p => p.kind === "PL崩し").length}<small>行</small>`)}${tile("番地数", `${new Set(picks.map(p => p.loc)).size}<small>か所</small>`)}</div>
    ${short.length ? `<section class="panel"><h2>在庫不足（番地に在庫が無い・足りない）</h2><div class="tw"><table class="tbl"><thead><tr><th>荷主</th><th>商品CD</th><th>商品名</th><th class="r">不足ケース</th><th>車両</th><th>届先</th></tr></thead><tbody>${short.map(s => `<tr class="un"><td>${esc(s.owner)}</td><td class="mono">${esc(s.item)}</td><td>${esc(s.name)}</td><td class="r mono b">${N(s.qty)}</td><td>${esc(s.who || "未配車")}</td><td class="meta">${esc(s.dest)}</td></tr>`).join("")}</tbody></table></div><p class="hint">入庫・棚卸で番地在庫を入れると解消します。不足のまま確定すると、あるだけ引いて残りは不足として記録します。</p></section>` : ""}
    ${lotWarn.length ? `<section class="panel"><h2>指定ロットの在庫が足りない出荷 <span class="count">${lotWarn.length}</span></h2><div class="tw"><table class="tbl"><thead><tr><th>荷主</th><th>商品CD</th><th>商品名</th><th>指定ロット</th><th class="r">足りないケース</th><th>車両</th><th>届先</th></tr></thead><tbody>${lotWarn.map(s => `<tr class="un"><td>${esc(s.owner)}</td><td class="mono">${esc(s.item)}</td><td>${esc(s.name)}</td><td class="mono b">${esc(s.lot)}</td><td class="r mono b">${N(s.qty)}</td><td>${esc(s.who || "未配車")}</td><td class="meta">${esc(s.dest)}</td></tr>`).join("")}</tbody></table></div><p class="hint">足りない分は賞味期限の古いロットから引き当て、「ロット違い」と表示しています。</p></section>` : ""}
    <section class="panel"><h2>トータルピッキング（番地順）</h2>${tbl(Object.values(tot), false)}</section>
    ${whoList.map(w => `<section class="panel"><h2>${w ? esc(w) : "未配車"}のピッキング（番地順）</h2>${tbl(groups[w].slice(), true)}</section>`).join("")}`;
}
function stockRows() { const lm = locMap(); const out = [];
  locOwners().forEach(o => (LOC.stock[o] || []).forEach((r, i) => out.push({ owner: o, i, id: r[0], item: String(r[1]), loc: String(r[2]), qty: Engine.num(r[3]), bbd: r[4] || "", inD: r[5] || "", lot: r[6] || "", name: nameOf(o, String(r[1])), pl: plOf(o, String(r[1])), l: lm[String(r[2])] })));
  return out; }
function vStock() {
  const q = locQ.trim(); let rows = stockRows().filter(r => (!locOwner || r.owner === locOwner) && (!q || (r.loc + r.item + r.name).includes(q)));
  rows.sort((a, b) => ((a.l || {}).seq ?? 1e9) - ((b.l || {}).seq ?? 1e9) || a.loc.localeCompare(b.loc) || a.bbd.localeCompare(b.bbd));
  const dirty = Object.keys(stockEdit).length; const today = todayIso();
  const soon = d => d && d < isoDate(addDays(new Date(), 30));
  return `<section class="panel"><div class="row-between"><div class="search"><select id="locOwner" aria-label="荷主"><option value="">全荷主</option>${locOwners().map(o => `<option${o === locOwner ? " selected" : ""}>${esc(o)}</option>`).join("")}</select><input type="search" id="locq" placeholder="番地・商品CD・商品名で検索" value="${esc(locQ)}" aria-label="検索"><span class="meta">${N(rows.length)}ロット・${N(rows.reduce((a, r) => a + r.qty, 0))}ケース</span></div>
      <div class="btns"><button data-act="xlsStock">在庫をExcelで保存</button></div></div>
    <p class="hint">番地やケース数を直して「保存」すると、移動・調整として記録します。ケースを0にすると削除です。賞味期限まで30日以内は黄色です。</p>
    <div class="tw grid"><table class="tbl edit"><thead><tr><th>番地</th><th>種類</th><th>荷主</th><th>商品CD</th><th>商品名</th><th class="r">ケース</th><th class="r">PL換算</th><th>賞味期限</th><th>ロット</th><th>入庫日</th></tr></thead><tbody>
    ${rows.slice(0, 400).map(r => { const k = r.owner + "|" + r.id; const e = stockEdit[k] || {};
      return `<tr${soon(r.bbd) ? ' class="hl"' : ""}><td><input id="se-l-${r.id}" list="loclist" data-se="${esc(k)}:loc" value="${esc(e.loc ?? r.loc)}" class="mono" aria-label="番地"></td><td class="meta">${r.l ? r.l.type : r.loc ? '<span class="pill p-bad">未登録</span>' : '<span class="pill p-warn">未割付</span>'}</td>
        <td><span class="otag" style="--oc:${ownerColor(r.owner)}">${esc(r.owner)}</span></td><td class="mono">${esc(r.item)}</td><td>${esc(r.name || "（商品マスタに無い）")}</td>
        <td><input id="se-q-${r.id}" class="num" data-se="${esc(k)}:qty" value="${esc(e.qty ?? r.qty)}" inputmode="decimal" aria-label="ケース"></td><td class="r mono">${r.pl ? N(r.qty / r.pl, 2) : ""}</td><td class="mono">${esc(r.bbd)}</td><td class="mono meta">${esc(r.lot)}</td><td class="mono meta">${esc(r.inD)}</td></tr>`; }).join("")}
    </tbody></table></div>${locDatalist()}</section>
    <div class="savebar${dirty ? " on" : ""}"><span>${dirty ? `変更 ${dirty}件（保存すると移動・調整として記録します）` : "変更はありません"}</span><button data-act="seReset" ${dirty ? "" : "disabled"}>元に戻す</button><button class="primary" data-act="seSave" ${dirty ? "" : "disabled"}>保存</button></div>`;
}
const locDatalist = () => `<datalist id="loclist">${LOC.locs.map(r => `<option value="${esc(r[0])}">${esc((r[2] || "PL") + " " + (r[1] || ""))}</option>`).join("")}</datalist>`;
function emptyLocs(type) { const used = new Set(stockRows().map(r => r.loc)); return LOC.locs.filter(r => (r[2] === "端数" ? "端数" : "PL") === type && !used.has(String(r[0]))).sort((a, b) => Engine.num(a[4]) - Engine.num(b[4])).map(r => String(r[0])); }
function vIn() {
  if (!inRows.length) inRows = [{ owner: locOwners()[0] || "", item: "", qty: "", bbd: "", loc: "" }];
  const plist = o => `<datalist id="pl-${ownerIdx(o)}">${S.products.filter(p => p[0] === o).slice(0, 1500).map(p => `<option value="${esc(p[1])}">${esc(p[2])}</option>`).join("")}</datalist>`;
  const rows = inRows.map((r, i) => { const item = r.item ? normItem(r.owner, r.item) : ""; const nm = item ? nameOf(r.owner, item) : ""; const pl = item ? plOf(r.owner, item) : 0;
    return `<tr><td><select id="in-o-${i}" data-in="${i}:owner" aria-label="荷主">${S.cfg.owners.map(o => o.name).map(o => `<option${o === r.owner ? " selected" : ""}>${esc(o)}</option>`).join("")}</select></td>
      <td><input id="in-i-${i}" list="pl-${ownerIdx(r.owner)}" data-in="${i}:item" value="${esc(r.item)}" class="mono" aria-label="商品CD"><div class="meta">${item ? (nm ? esc(nm) : '<span style="color:var(--bad)">商品マスタに無い</span>') : ""}${pl ? `・1PL ${N(pl)}ケース` : ""}</div></td>
      <td><input id="in-q-${i}" class="num" data-in="${i}:qty" value="${esc(r.qty)}" inputmode="decimal" aria-label="ケース"></td>
      <td><input id="in-b-${i}" type="date" data-in="${i}:bbd" value="${esc(r.bbd)}" aria-label="賞味期限"></td>
      <td><input id="in-t-${i}" data-in="${i}:lot" value="${esc(r.lot || "")}" class="mono" style="width:7rem" aria-label="ロット"></td>
      <td><input id="in-d-${i}" type="date" data-in="${i}:date" value="${esc(r.date || "")}" aria-label="入庫日"></td>
      <td><input id="in-l-${i}" list="loclist" data-in="${i}:loc" value="${esc(r.loc)}" class="mono" aria-label="番地"><button class="x" data-act="inSuggest" data-row="${i}" title="空き番地を入れる">空き</button></td>
      <td><button class="x" data-act="inDel" data-row="${i}" aria-label="行を削除">×</button></td></tr>`; }).join("");
  return `<section class="panel"><h2>入庫を入力</h2><p class="hint">1行＝1か所に置いた分です。「空き」で、1PL以上ならPL番地、端数なら端数棚の空きを入れます。登録すると在庫画面の日次の入庫ケースにも足します。</p>
    <div class="tw"><table class="tbl edit"><thead><tr><th>荷主</th><th style="min-width:12rem">商品CD</th><th>ケース</th><th>賞味期限</th><th>ロット</th><th>入庫日<small>（空＝今日）</small></th><th style="min-width:9rem">番地</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    ${[...new Set(inRows.map(r => r.owner))].map(plist).join("")}${locDatalist()}
    <div class="btns" style="margin-top:8px"><button data-act="inAdd">＋ 行を追加</button><button class="primary" data-act="inSave">入庫を登録</button>${inRows.some(r => r.item || r.qty) ? '<button data-act="inClear">入力をすべて消す</button>' : ""}</div></section>
    <section class="panel"><h2>入庫データを読み込む</h2><p class="hint">大塚の入荷予定データ（CSV）・入出庫データは、この画面か取込画面にドラッグするだけで入庫の行（商品コード・入荷予定ケース数量・ロット・納品日。賞味期限は出荷データで分かったロットの期限日から）を入れます。ほかのExcel／CSVの入庫データ（入荷予定・入庫実績など）を選ぶと、上の入庫の表に行を入れます。見出しの名前で列を判断します：<b>商品CD</b>（品番・商品コード）、<b>ケース</b>（入庫数・数量）は必須、<b>荷主・賞味期限・入庫日・番地</b>はあれば使います。荷主の列が無いときは、ファイル名（例「大塚_入庫.xlsx」）か、下で選んだ荷主にします。</p>
    <p class="hint">番地が空の行は、1PLの入数で分けて、PL分は空きPL番地へ、端数は同じ商品の端数棚（無ければ空きの端数棚）へ自動で割り付けます。中身を確かめてから「入庫を登録」を押すと、番地在庫と在庫画面（日次の入庫ケース）の両方に反映します。番地を使わない荷主（サンヨーなど）の行は、在庫画面の入庫ケースにだけ足します。</p>
    <div class="btns"><label>荷主の列が無いとき<select id="in-fowner" data-inowner>${S.cfg.owners.map(o => `<option${o.name === inFileOwner ? " selected" : ""}>${esc(o.name)}</option>`).join("")}</select></label><label class="btn file primary">入庫データを選ぶ<input type="file" accept=".xlsx,.xls,.csv,.txt" data-infile hidden></label></div></section>
    <section class="panel"><h2>棚卸・最初の在庫を読み込む</h2><p class="hint">Excel／CSVで「荷主・商品CD・ケース（在庫数）・賞味期限（期限日）・ロット・番地」の列がある表を選びます（見出しの名前で列を判断します。大塚の在庫表 ZAI030 もそのまま読めます）。読み込んだ荷主の番地在庫は、その内容に置き換わります。番地の列が無いときは、番地マスタがあれば空き番地へ割り付け、無ければ「未割付」で入れます。</p>
    <label class="btn file">棚卸ファイルを選ぶ<input type="file" accept=".xlsx,.xls,.csv,.txt" data-stockfile hidden></label></section>
    <section class="panel"><h2>大塚の在庫表（棚卸業務指示書PDF）</h2><p class="hint">大塚のシステムから出した「棚卸業務指示書」のPDFを、この画面か取込画面にドラッグするだけで読み込み、大塚の番地在庫をロットごとに置き換えます。そのあと、上の配送日の出荷（配車の引き当て）を引いた「出荷後の在庫表」を、同じ形のPDFで出せます。</p>
    <div class="btns"><label class="btn file primary">在庫表PDFを読み込む<input type="file" accept=".pdf" data-zaipdf hidden></label><button data-act="zaiAfter">${esc(shortDate(S.date))}着 出荷後の在庫表をPDFで保存</button></div></section>`;
}
function vMap() {
  if (!LOC.locs.length) return `<section class="panel empty"><p>番地がまだありません。「番地マスタ」で作ってください。</p></section>`;
  const used = {}; stockRows().forEach(r => { const x = used[r.loc] || (used[r.loc] = { qty: 0, pl: 0, lots: 0, items: new Set(), soon: false }); x.qty += r.qty; x.pl += r.pl ? r.qty / r.pl : 0; x.lots++; x.items.add(r.name || r.item); if (r.bbd && r.bbd < isoDate(addDays(new Date(), 30))) x.soon = true; });
  const pk = {}; if (S.lines.length && !S.day.confirmed) dayAlloc().picks.forEach(p => pk[p.loc] = (pk[p.loc] || 0) + p.qty);
  const zones = {}; LOC.locs.forEach(r => (zones[r[1] || "（エリアなし）"] = zones[r[1] || "（エリアなし）"] || []).push(r));
  const tot = LOC.locs.length, occ = LOC.locs.filter(r => used[r[0]]).length;
  return `<div class="tiles">${tile("番地", `${N(tot)}<small>か所</small>`)}${tile("使用中", `${N(occ)}<small>か所 ${tot ? N(occ / tot * 100, 0) : 0}%</small>`)}${tile("空き", `${N(tot - occ)}<small>か所</small>`)}${tile("今日の引き当て", `${Object.keys(pk).length}<small>か所</small>`)}</div>
    <section class="panel"><h2>レイアウト（エリアごと・番地順）</h2><p class="hint">色：<span class="lc">空き</span> <span class="lc u">使用中</span> <span class="lc s">期限30日以内あり</span> <span class="lc p">今日ピッキング</span>。列ごとに段を下から積んで表示し、数字はケース数です。番地にマウスを置くと中身が出ます。</p>
    ${Object.entries(zones).map(([z, rs]) => { const cols = {}; rs.sort((a, b) => Engine.num(a[4]) - Engine.num(b[4])).forEach(r => { const k = String(r[0]).split("-").slice(0, -1).join("-") || String(r[0]); (cols[k] = cols[k] || []).push(r); });
      const cell = r => { const u = used[r[0]]; const c = pk[r[0]] ? "p" : u && u.soon ? "s" : u ? "u" : "";
        return `<div class="cell ${c}${r[2] === "端数" ? " fr" : ""}" title="${esc(r[0])}（${esc(r[2] || "PL")}）${u ? `\n${N(u.qty)}ケース・${N(u.pl, 1)}PL\n${esc([...u.items].slice(0, 4).join(" / "))}` : "\n空き"}${pk[r[0]] ? `\n今日 ${N(pk[r[0]])}ケース出庫` : ""}"><span>${u ? N(u.qty) : ""}</span></div>`; };
      return `<div class="zone"><b>${esc(z)}</b><div class="racks">${Object.entries(cols).map(([k, cs]) => `<div class="rack"><div class="lvls">${cs.slice().reverse().map(cell).join("")}</div><div class="rk">${esc(k.split("-").pop())}</div></div>`).join("")}</div></div>`; }).join("")}</section>`;
}
function vLocs() {
  if (!locEdit) locEdit = clone(LOC.locs);
  const dirty = JSON.stringify(locEdit) !== JSON.stringify(LOC.locs);
  return `<section class="panel"><h2>番地を自動で作る</h2><div class="form gen">
      <label>番地の頭（例 2F-A）<input id="g-pre" value="2F-A"></label><label>列 から<input id="g-c1" class="num" value="1"></label><label>列 まで<input id="g-c2" class="num" value="10"></label>
      <label>段の数<input id="g-lv" class="num" value="3"></label><label>種類<select id="g-type"><option>PL</option><option>端数</option></select></label><label>容量（PL）<input id="g-cap" class="num" value="1"></label></div>
      <p class="hint">「2F-A-01-1」（頭-列-段）の形で作り、作った順にピッキングの順番を付けます。1.1PLネステナー3段なら「段の数 3・容量 1」です。端数棚は種類を「端数」にします。</p>
      <div class="btns"><button data-act="genLocs">番地を追加</button><label class="btn file">番地一覧のExcelを読み込む<input type="file" accept=".xlsx,.xls,.csv" data-locfile hidden></label></div></section>
    <section class="panel"><h2>番地マスタ <span class="mono">${N(locEdit.length)}か所</span></h2><p class="hint">順番＝ピッキングで回る順（小さい順）。</p>
    <div class="tw grid"><table class="tbl edit"><thead><tr><th>番地</th><th>エリア</th><th>種類</th><th>容量PL</th><th>順番</th><th>備考</th><th></th></tr></thead><tbody>
    ${locEdit.slice(0, 600).map((r, i) => `<tr><td><input id="lc-${i}-0" data-lc="${i}:0" value="${esc(r[0])}" class="mono"></td><td><input id="lc-${i}-1" data-lc="${i}:1" value="${esc(r[1] || "")}"></td>
      <td><select id="lc-${i}-2" data-lc="${i}:2"><option${r[2] !== "端数" ? " selected" : ""}>PL</option><option${r[2] === "端数" ? " selected" : ""}>端数</option></select></td><td><input id="lc-${i}-3" data-lc="${i}:3" value="${esc(r[3] ?? 1)}" class="num"></td>
      <td><input id="lc-${i}-4" data-lc="${i}:4" value="${esc(r[4] ?? "")}" class="num"></td><td><input id="lc-${i}-5" data-lc="${i}:5" value="${esc(r[5] || "")}"></td><td><button class="x" data-act="lcDel" data-row="${i}" aria-label="削除">×</button></td></tr>`).join("")}
    </tbody></table></div></section>
    <section class="panel"><h2>番地在庫を使う荷主</h2><div class="btns">${S.cfg.owners.map(o => `<label class="chk"><input type="checkbox" data-locowner="${esc(o.name)}" ${locOwners().includes(o.name) ? "checked" : ""}> ${esc(o.name)}</label>`).join("")}</div></section>
    <div class="savebar${dirty ? " on" : ""}"><span>${dirty ? "保存していない変更があります" : "変更はありません"}</span><button data-act="lcReset" ${dirty ? "" : "disabled"}>元に戻す</button><button class="primary" data-act="lcSave" ${dirty ? "" : "disabled"}>保存</button></div>`;
}

/* ---------- 操作 ---------- */
async function locAction(a, b) {
  if (a === "inAdd") { const last = inRows[inRows.length - 1] || {}; inRows.push({ owner: last.owner || locOwners()[0], item: "", qty: "", bbd: last.bbd || "", loc: "" }); return render(); }
  if (a === "inDel") { inRows.splice(+b.dataset.row, 1); return render(); }
  if (a === "inSuggest") { const r = inRows[+b.dataset.row]; const item = normItem(r.owner, r.item); const pl = plOf(r.owner, item); const want = pl && Engine.num(r.qty) >= pl ? "PL" : "端数";
    const taken = new Set(inRows.map(x => x.loc).filter(Boolean)); let c = emptyLocs(want).filter(x => !taken.has(x));
    if (want === "端数") { const same = stockRows().find(x => x.owner === r.owner && x.item === item && x.l && x.l.type === "端数"); if (same) c = [same.loc].concat(c); }
    if (!c.length) return toast(`空いている${want}番地がありません`, true); r.loc = c[0]; return render(); }
  if (a === "inSave") {
    const lm = locMap(); const ok = [], errs = [];
    const lo = new Set(locOwners());
    inRows.forEach((r, i) => { if (!r.item && !r.qty) return; const item = normItem(r.owner, r.item); const q = Engine.num(r.qty);
      if (!item || !(q > 0)) errs.push(`${i + 1}行目：商品CDとケースを入れてください`); else if (lo.has(r.owner) && LOC.locs.length && !lm[r.loc]) errs.push(`${i + 1}行目：番地「${r.loc}」は番地マスタにありません`); else ok.push({ ...r, item, qty: q, date: /^\d{4}-\d{2}-\d{2}$/.test(r.date || "") ? r.date : "" }); });
    if (errs.length) return toast(errs[0], true); if (!ok.length) return;
    // 大塚：在庫表（PDF）の出力日以前の入庫で、在庫表の「入庫」に同じロット・同じケース以上が入っているものは二重になる
    const dup = []; for (const o of new Set(ok.map(r => r.owner))) { const pr = await zrPrinted(o); if (!pr) continue; const zr = await DB.get("zairep", "o" + ownerIdx(o)); if (!zr) continue;
      const zin = await zrInMap(o);
      ok.forEach(r => { if (r.owner !== o) return; if (zrHasIn(pr.slice(0, 10), zin, r.item, r.lot, r.qty, r.date || todayIso())) dup.push(r); }); }
    if (dup.length) { const a = await ask(`次の${dup.length}行は、大塚の在庫表（出力 ${await zrPrinted(dup[0].owner)}）の在庫にもう入っています（入庫日が出力日より前か、在庫表の「入庫」に同じロットがある）。登録すると二重になります。\n${dup.slice(0, 6).map(r => `・${r.item} ロット${r.lot} ${N(r.qty)}ケース`).join("\n")}${dup.length > 6 ? "\n…" : ""}\nこの${dup.length}行を除いて登録しますか？（「キャンセル」で登録しない）`, "除いて登録"); if (!a) return;
      dup.forEach(r => ok.splice(ok.indexOf(r), 1)); if (!ok.length) { inRows = []; render(); return toast("在庫表に入っている入庫だけだったので、登録しませんでした"); } }
    try { busy(true, "入庫を登録中"); await loadLoc(true); const ts = new Date().toISOString(), d = todayIso();
      const okL = ok.filter(r => lo.has(r.owner));
      okL.forEach(r => (LOC.stock[r.owner] = LOC.stock[r.owner] || []).push([lotId(), r.item, r.loc, r.qty, r.bbd || "", r.date || d, String(r.lot || "").trim()]));
      for (const o of new Set(okL.map(r => r.owner))) await saveStock(o);
      for (const o of new Set(ok.filter(r => r.lot && r.bbd).map(r => r.owner))) await learnLots(o, ok.filter(r => r.owner === o && r.lot && r.bbd).map(r => [r.item, r.lot, r.bbd]));
      await logMoves(ok.map(r => [ts, "入庫", r.owner, r.item, r.loc || "", r.qty, r.bbd || "", [r.lot ? "ロット " + r.lot : "", r.date && r.date !== d ? "入庫日 " + r.date : ""].filter(Boolean).join("・")]));
      // 日次在庫の入庫ケースにも足す（入庫日の月・日へ）
      const byM = {}; ok.forEach(r => { const dd = r.date || d; (byM[dd.slice(0, 7)] = byM[dd.slice(0, 7)] || []).push([r, +dd.slice(8)]); });
      for (const m of Object.keys(byM)) { const inv = (await DB.get("inv", m)) || { owners: {} }; inv.owners = inv.owners || {};
        byM[m].forEach(([r, day]) => { const od = inv.owners[r.owner] = inv.owners[r.owner] || { prev: {}, days: {} }; od.days = od.days || {}; const e = od.days[day] = od.days[day] || {}; e.in = Engine.num(e.in) + r.qty; });
        await DB.set("inv", m, inv); if (S.inv && S.inv.month === m) S.inv.data = inv; }
      toast(`${ok.length}行を入庫しました`); inRows = []; render(); } catch (e) { toast(dbErr(e), true); } finally { busy(false); } return; }
  if (a === "inClear") { inRows = []; return render(); }
  if (a === "seReset") { stockEdit = {}; return render(); }
  if (a === "seSave") {
    const lm = locMap(); const bad = Object.values(stockEdit).find(e => e.loc != null && !lm[e.loc]); if (bad) return toast(`番地「${bad.loc}」は番地マスタにありません`, true);
    try { busy(true, "保存中"); await loadLoc(true); const ts = new Date().toISOString(), log = [], touched = {};
      Object.entries(stockEdit).forEach(([k, e]) => { const [o, id] = k.split("|"); const rows = LOC.stock[o] || []; const r = rows.find(x => x[0] === id); if (!r) return;
        if (e.loc != null && e.loc !== r[2]) { log.push([ts, "移動", o, r[1], r[2] + "→" + e.loc, r[3], r[4], ""]); r[2] = e.loc; }
        if (e.qty != null && Engine.num(e.qty) !== Engine.num(r[3])) { log.push([ts, "調整", o, r[1], r[2], Engine.num(e.qty) - Engine.num(r[3]), r[4], ""]); r[3] = Engine.num(e.qty); }
        touched[o] = 1; });
      for (const o of Object.keys(touched)) { LOC.stock[o] = LOC.stock[o].filter(r => Engine.num(r[3]) > 0); await saveStock(o); }
      await logMoves(log); stockEdit = {}; toast(`${log.length}件の移動・調整を保存しました`); render(); } catch (e) { toast(dbErr(e), true); } finally { busy(false); } return; }
  if (a === "genLocs") { const pre = $("#g-pre").value.trim(), c1 = Engine.num($("#g-c1").value), c2 = Engine.num($("#g-c2").value), lv = Engine.num($("#g-lv").value) || 1, type = $("#g-type").value, cap = Engine.num($("#g-cap").value) || 1;
    if (!pre || !(c2 >= c1)) return toast("番地の頭と列の範囲を入れてください", true);
    const have = new Set(locEdit.map(r => String(r[0]))); let seq = Math.max(0, ...locEdit.map(r => Engine.num(r[4]))); let n = 0; const zone = pre;
    for (let c = c1; c <= c2; c++) for (let l = 1; l <= lv; l++) { const code = `${pre}-${String(c).padStart(2, "0")}-${l}`; if (have.has(code)) continue; locEdit.push([code, zone, type, cap, ++seq, ""]); n++; }
    toast(`${n}か所を追加しました。「保存」で確定します`); return render(); }
  if (a === "lcDel") { locEdit.splice(+b.dataset.row, 1); return render(); }
  if (a === "lcReset") { locEdit = null; return render(); }
  if (a === "lcSave") { const codes = locEdit.map(r => String(r[0]).trim()).filter(Boolean); if (new Set(codes).size !== codes.length) return toast("同じ番地が2つあります", true);
    try { busy(true, "保存中"); await DB.set("master", "locs-0", { rows: locEdit.filter(r => String(r[0]).trim()) }); LOC.locs = clone(locEdit.filter(r => String(r[0]).trim())); locEdit = null; toast("番地マスタを保存しました"); render(); } catch (e) { toast(dbErr(e), true); } finally { busy(false); } return; }
  if (a === "xlsPick") { const lm = locMap(); const { picks, short } = S.day.confirmed && S.day.alloc ? { picks: S.day.alloc.map(a => ({ owner: a[0], item: a[1], loc: a[2], qty: a[3], bbd: a[4], kind: a[7], who: a[8], dest: a[9] })), short: [] } : dayAlloc();
    const seq = p => (lm[p.loc] || {}).seq ?? 1e9; const head = ["番地", "区分", "荷主", "商品CD", "商品名", "ケース", "賞味期限", "届先", "チェック"];
    const sheet = (name, ps) => ({ name, cols: [12, 7, 7, 11, 30, 7, 11, 30, 7], rows: [head].concat(ps.slice().sort((a, b) => seq(a) - seq(b) || a.loc.localeCompare(b.loc)).map(p => [p.loc, p.kind, p.owner, p.item, nameOf(p.owner, p.item), p.qty, p.bbd, p.dest, ""])) });
    const whos = [...new Set(picks.map(p => p.who || ""))];
    return saveXlsx(`ピッキング_${S.date}.xlsx`, [sheet("トータル", picks)].concat(whos.map(w => sheet(w || "未配車", picks.filter(p => (p.who || "") === w))), short.length ? [{ name: "在庫不足", rows: [["荷主", "商品CD", "商品名", "不足ケース", "車両", "届先"]].concat(short.map(s => [s.owner, s.item, nameOf(s.owner, s.item), s.qty, s.who || "未配車", s.dest])) }] : [])); }
  if (a === "xlsStock") { const rows = stockRows(); return saveXlsx(`番地在庫_${todayIso()}.xlsx`, [{ name: "番地在庫", cols: [12, 7, 7, 11, 30, 8, 8, 11, 11], rows: [["番地", "種類", "荷主", "商品CD", "商品名", "ケース", "PL換算", "賞味期限", "入庫日"]].concat(rows.map(r => [r.loc, r.l ? r.l.type : "未登録", r.owner, r.item, r.name, r.qty, r.pl ? Math.round(r.qty / r.pl * 100) / 100 : "", r.bbd, r.inD])) }]); }
}
async function importLocFile(file) {
  try { const rows = (await readRows(file)).filter(r => r.some(c => String(c).trim())); const h = rows[0].map(x => String(x).replace(/\s/g, ""));
    const f = re => h.findIndex(x => re.test(x)); const ix = { code: f(/番地|ロケ/), zone: f(/エリア|区画|ゾーン/), type: f(/種類|区分/), cap: f(/容量/), seq: f(/順/) };
    if (ix.code < 0) throw new Error("「番地」の列が見つかりません"); let seq = Math.max(0, ...locEdit.map(r => Engine.num(r[4]))); const have = new Set(locEdit.map(r => String(r[0]))); let n = 0;
    rows.slice(1).forEach(r => { const code = String(r[ix.code] || "").trim(); if (!code || have.has(code)) return; have.add(code);
      locEdit.push([code, ix.zone >= 0 ? r[ix.zone] : code.split("-").slice(0, 2).join("-"), ix.type >= 0 && /端数|バラ/.test(r[ix.type]) ? "端数" : "PL", ix.cap >= 0 ? Engine.num(r[ix.cap]) || 1 : 1, ix.seq >= 0 && Engine.num(r[ix.seq]) ? Engine.num(r[ix.seq]) : ++seq, ""]); n++; });
    toast(`${n}か所を読み込みました。「保存」で確定します`); render(); } catch (e) { toast(e.message || "読み込めませんでした", true); }
}
async function importStockFile(file) {
  try { await loadLoc(); const all = (await readRows(file)).filter(r => r.some(c => String(c ?? "").trim()));
    const hi = all.findIndex(r => r.some(c => /商品|品番/.test(String(c ?? "")))); if (hi < 0) throw new Error("「商品CD」の見出しが見つかりません");
    const h = all[hi].map(x => String(x ?? "").replace(/\s/g, "")); const f = (re, no) => h.findIndex(x => re.test(x) && !(no && no.test(x)));
    const ix = { owner: f(/荷主名/) >= 0 ? f(/荷主名/) : f(/荷主/), item: f(/商品(CD|コード|ｺｰﾄﾞ)|品番|^商品$/), loc: f(/番地|ロケ/), bbd: f(/賞味|期限/), lot: f(/ロット/), inq: f(/^入庫数\(ケース\)$|^入庫ケース$/),
      qty: f(/在庫数\(ケース\)|在庫ケース|在庫数/, /バラ/) >= 0 ? f(/在庫数\(ケース\)|在庫ケース|在庫数/, /バラ/) : f(/ケース|数量/, /入数|バラ|前日|入庫|出庫|PL/) };
    if (ix.item < 0 || ix.qty < 0) throw new Error("「商品CD」と「ケース（在庫数）」の列が必要です");
    const lm = locMap(), hasLocs = LOC.locs.length > 0, lo = new Set(locOwners()); const add = {}, inSum = {}; const errs = []; let noItem = 0, estB = 0;
    const fo = guessOwner(file.name) || locOwner || locOwners()[0];
    for (const o of locOwners()) await loadLotB(o);
    all.slice(hi + 1).forEach((r, k) => { const rn = hi + k + 2; const q = Engine.num(r[ix.qty]); const raw = String(r[ix.item] ?? "").trim(); if (!raw || !(q > 0)) return;
      const ov = ix.owner >= 0 ? String(r[ix.owner] ?? "").trim() : ""; const owner = ov ? (guessOwner(ov) || ov) : fo;
      if (!lo.has(owner)) { errs.push(`${rn}行目：荷主「${owner}」は番地在庫の対象外`); return; }
      const item = resolveItem(owner, raw); if (!prodOf(owner, item)) noItem++;
      const loc = ix.loc >= 0 ? String(r[ix.loc] ?? "").trim() : ""; if (loc && !lm[loc]) { errs.push(`${rn}行目：番地「${loc}」が番地マスタに無い`); return; }
      const lot = ix.lot >= 0 ? String(r[ix.lot] ?? "").trim() : ""; let b = ix.bbd >= 0 ? normDate(r[ix.bbd]) : ""; if ((!b || b < "2010") && lot) { b = bbdFor(owner, item, lot); if (b) estB++; }
      (add[owner] = add[owner] || []).push({ item, loc, q, b, lot }); if (ix.inq >= 0) inSum[owner] = (inSum[owner] || 0) + Engine.num(r[ix.inq]); });
    const owners = Object.keys(add); if (!owners.length) throw new Error(errs[0] ? "読み込める行がありません：" + errs[0] : "読み込める行がありません");
    // 番地が無い行：番地マスタがあればPL・端数に分けて空き番地へ。無ければ「未割付」のまま
    const taken = new Set(); const nextLoc = type => { const c = emptyLocsAll(type, taken); if (!c.length) return ""; taken.add(c[0]); return c[0]; };
    const today = todayIso(); const out = {}; let unset = 0;
    owners.forEach(o => { out[o] = []; add[o].forEach(x => { const push = (loc, q) => { if (!loc) unset++; out[o].push([lotId(), x.item, loc, q, x.b, today, x.lot]); };
      if (x.loc || !hasLocs) return push(x.loc, x.q);
      const pl = plOf(o, x.item); let rest = x.q; if (pl > 0) while (rest >= pl - 1e-9) { push(nextLoc("PL"), pl); rest -= pl; }
      if (rest > 1e-9) { const same = out[o].find(r => r[1] === x.item && r[2] && (lm[r[2]] || {}).type === "端数"); push(same ? same[2] : nextLoc("端数") || (pl > 0 ? "" : nextLoc("PL")), Math.round(rest * 1000) / 1000); } }); });
    const fd = (file.name.match(/(20\d{2})(\d{2})(\d{2})/) || []); const day = fd[1] ? `${fd[1]}-${fd[2]}-${fd[3]}` : today;
    const cs = o => out[o].reduce((a, r) => a + r[3], 0);
    const msg = `${owners.map(o => `${o}：${out[o].length}ロット・${N(cs(o))}ケース`).join("\n")}\nこの荷主の番地在庫を、この内容に置き換えます。`
      + (unset ? `\n番地が決まっていない ${unset}行は「未割付」で入れます（あとで番地在庫の画面で番地を入れられます）。` : "")
      + (estB ? `\n期限日が空・仮の日付の ${estB}行は、出荷データで分かっているロットの期限日を入れました。` : "")
      + (noItem ? `\n商品マスタに無い商品 ${noItem}行。` : "") + (errs.length ? `\n読めなかった行 ${errs.length}件（例：${errs[0]}）` : "")
      + (Object.keys(inSum).some(o => inSum[o] > 0) ? `\n在庫画面の ${day.slice(5).replace("-", "/")} の入庫ケースに ${owners.filter(o => inSum[o] > 0).map(o => `${o} ${N(inSum[o])}`).join("・")} を入れます。` : "");
    if (!await ask(msg, "置き換える")) return;
    busy(true, "在庫を保存中"); await loadLoc(true); const ts = new Date().toISOString();
    for (const o of owners) { LOC.stock[o] = out[o]; await saveStock(o); }
    await logMoves(owners.flatMap(o => out[o].map(r => [ts, "棚卸", o, r[1], r[2], r[3], r[4], file.name])));
    const io = owners.filter(o => inSum[o] > 0); if (io.length) { const m = day.slice(0, 7), dn = +day.slice(8); const inv = (await DB.get("inv", m)) || { owners: {} }; inv.owners = inv.owners || {};
      io.forEach(o => { const od = inv.owners[o] = inv.owners[o] || { prev: {}, days: {} }; od.days = od.days || {}; const e = od.days[dn] = od.days[dn] || {}; e.in = inSum[o]; });
      await DB.set("inv", m, inv); if (S.inv && S.inv.month === m) S.inv.data = inv; }
    toast(`在庫を読み込みました（${owners.map(o => `${o} ${N(cs(o))}ケース`).join("・")}）`); lsub = "stock"; render(); } catch (e) { toast(e.code ? dbErr(e) : (e.message || "読み込めませんでした"), true); } finally { busy(false); }
}
/* 商品CD：取込データと同じ形にそろえる。違う体系（大塚の4桁の商品コードなど）は商品マスタの備考「商品コード○○」で引く */
function resolveItem(owner, raw) { const item = normItem(owner, raw); if (prodOf(owner, item)) return item;
  const k = String(raw).replace(/^0+/, ""); const p = S.products.find(p => p[0] === owner && new RegExp("商品コード0*" + k + "(?!\\d)").test(String(p[12] || ""))); return p ? String(p[1]) : item; }
/* ロット番号（202708H・2027089・2027071015 など）→ 賞味期限 */
function lotBbd(lot) { const s = String(lot).replace(/\s/g, ""); let m = s.match(/^(20\d{2})(0[1-9]|1[0-2])([0-3]\d)\d{2}$/); if (m && +m[3] >= 1 && +m[3] <= 31) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(20\d{2})(0[1-9]|1[0-2])/); if (!m) return ""; const d = new Date(+m[1], +m[2], 0); return `${m[1]}-${m[2]}-${String(d.getDate()).padStart(2, "0")}`; }
function emptyLocsAll(type, taken) { return emptyLocs(type).filter(x => !taken.has(x)); }

/* 入庫データ（Excel／CSV）→ 入庫の表へ。番地が空ならPL・端数に分けて空き番地を割り付ける */
function normDate(v) { if (v == null || v === "") return ""; if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`; if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
  let b = String(v).trim().replace(/[\/.]/g, "-").replace(/年|月/g, "-").replace(/日/, ""); const m = b.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  if (/^\d{8}$/.test(b)) return `${b.slice(0, 4)}-${b.slice(4, 6)}-${b.slice(6)}`;
  const u = b.match(/^(\d{1,2})-(\d{1,2})-(\d{2}|\d{4})$/); if (u) { const y = u[3].length === 2 ? 2000 + +u[3] : +u[3]; return `${y}-${u[1].padStart(2, "0")}-${u[2].padStart(2, "0")}`; } return ""; }
/* 大塚の入出庫データ（FD形式のCSV：倉庫取引区分・物流コード・梱数量・ロット・期限日の列）か調べる */
function fdInfo(all) {
  // 大塚の入荷予定データ（入荷センター名称・入荷予定ケース数量・ロットの列）
  const hy = all.findIndex(r => r.some(c => String(c ?? "").includes("入荷予定ケース数量")));
  if (hy >= 0) { const h = all[hy].map(x => String(x ?? "").replace(/\s/g, "")); const f = n => h.indexOf(n);
    const ix = { name: f("ＩＤ名称"), item: f("商品コード"), cs: f("入荷予定ケース数量"), bara: f("入荷予定バラ数量"), irime: f("ケース入目"), lot: f("ロット"), bbd: h.findIndex(x => /期限|賞味/.test(x)), date: f("納品日"), date2: f("伝票日付"), wh: f("入荷センター名称") };
    if (ix.item < 0 || ix.cs < 0) return null; const body = all.slice(hy + 1).filter(r => String(r[ix.item] ?? "").trim());
    return { hi: hy, ix, isIn: r => !!String(r[ix.item] ?? "").trim() && !/出/.test(String(r[ix.name] ?? "")), ins: body.length, sales: 0, kind: "入荷予定" }; }
  const hi = all.findIndex(r => r.some(c => String(c ?? "").includes("倉庫取引区分"))); if (hi < 0) return null;
  const h = all[hi].map(x => String(x ?? "").replace(/\s/g, "")); const f = n => h.indexOf(n);
  const ix = { code: f("倉庫取引区分"), name: f("倉庫取引名称"), item: f("物流コード"), item2: f("荷主商品コード"), cs: f("梱数量"), bara: f("端数"), irime: h.findIndex(x => /^入目１/.test(x)), lot: f("ロット"), bbd: f("期限日"), date: f("倉庫会計日付"), date2: f("納品日"), wh: f("倉庫名称１") };
  if (ix.item < 0 || ix.cs < 0) return null;
  const isIn = r => { const nm = String(r[ix.name] ?? ""); const cd = String(r[ix.code] ?? "").trim(); return cd !== "11" && /入|仕入|返品/.test(nm) && !/出/.test(nm); };
  const body = all.slice(hi + 1); return { hi, ix, isIn, ins: body.filter(isIn).length, sales: body.filter(r => String(r[ix.code] ?? "").trim() === "11").length };
}
async function importInFile(file, opt = {}) {
  try { await loadLoc(); const all = (await readRows(file)).filter(r => r.some(c => String(c ?? "").trim()));
    const fd = fdInfo(all); if (fd) return importInFd(file, all, fd, opt);
    let hi = all.findIndex(r => r.some(c => /商品|品番|品目/.test(String(c ?? "")))); if (hi < 0) throw new Error("「商品CD」の見出しが見つかりません");
    const h = all[hi].map(x => String(x ?? "").replace(/\s/g, "")); const f = (re, no) => h.findIndex(x => re.test(x) && !(no && no.test(x)));
    const ix = { owner: f(/荷主/), item: f(/商品(CD|コード|ｺｰﾄﾞ|番号)|品番|品目(CD|コード)|^JAN/), qty: f(/ケース|ｹｰｽ|入庫数|入荷数|数量|^cs$/i, /入数|PL|パレット/), bbd: f(/賞味|期限/), date: f(/入庫日|入荷日|日付|年月日/), loc: f(/番地|ロケ/) };
    if (ix.item < 0) ix.item = f(/商品|品番/, /名/); if (ix.item < 0 || ix.qty < 0) throw new Error("「商品CD」と「ケース（入庫数）」の列が必要です");
    const fo = guessOwner(file.name) || inFileOwner || S.cfg.owners[0].name; const lo = new Set(locOwners());
    const taken = new Set(inRows.map(x => x.loc).filter(Boolean)); const nextLoc = type => { const c = emptyLocs(type).filter(x => !taken.has(x)); if (!c.length) return ""; taken.add(c[0]); return c[0]; };
    const add = [], warn = []; let noLoc = 0;
    all.slice(hi + 1).forEach((r, k) => { const raw = String(r[ix.item] ?? "").trim(); const q = Engine.num(r[ix.qty]); if (!raw || !(q > 0)) return;
      let owner = ix.owner >= 0 ? (guessOwner(String(r[ix.owner] ?? "")) || String(r[ix.owner] ?? "").trim()) : fo; if (!S.cfg.owners.some(o => o.name === owner)) { warn.push(`${hi + k + 2}行目：荷主「${owner}」`); return; }
      const item = resolveItem(owner, raw), bbd = ix.bbd >= 0 ? normDate(r[ix.bbd]) : "", date = ix.date >= 0 ? normDate(r[ix.date]) : "";
      const base = { owner, item, bbd, date };
      if (!lo.has(owner)) { add.push({ ...base, qty: String(q), loc: "" }); return; }
      const given = ix.loc >= 0 ? String(r[ix.loc] ?? "").trim() : ""; if (given) { add.push({ ...base, qty: String(q), loc: given }); return; }
      const pl = plOf(owner, item); let rest = q;
      if (pl > 0) while (rest >= pl - 1e-9) { const l = nextLoc("PL"); if (!l) noLoc++; add.push({ ...base, qty: String(pl), loc: l }); rest -= pl; }
      if (rest > 1e-9) { const same = stockRows().find(x => x.owner === owner && x.item === item && x.l && x.l.type === "端数") || add.find(x => x.owner === owner && x.item === item && x.loc && (locMap()[x.loc] || {}).type === "端数");
        let l = same ? same.loc : nextLoc("端数"); if (!l && pl <= 0) l = nextLoc("PL"); if (!l) noLoc++; add.push({ ...base, qty: String(Math.round(rest * 1000) / 1000), loc: l }); } });
    if (!add.length) throw new Error(warn.length ? "読み込める行がありません：" + warn[0] : "読み込める行がありません");
    inRows = inRows.filter(r => r.item || r.qty).concat(add); lsub = "in"; S.tab = "loc";
    const owners = [...new Set(add.map(r => r.owner))]; const cs = add.reduce((a, r) => a + Engine.num(r.qty), 0);
    toast(`${owners.join("・")}：${add.length}行・${N(cs)}ケースを入庫の表に入れました。${noLoc ? `空き番地が足りない行 ${noLoc}件。` : ""}${warn.length ? `読めなかった行 ${warn.length}件。` : ""}確かめて「入庫を登録」を押してください`, !!(noLoc || warn.length));
    render(); } catch (e) { toast(e.message || "読み込めませんでした", true); }
}

async function importInFd(file, all, fd, opt) {
  const { ix } = fd; const owner = guessOwner(file.name) || (S.cfg.owners.find(o => /大塚/.test(o.name)) || {}).name || inFileOwner;
  const oc = S.cfg.owners.find(o => o.name === owner) || {}; const whWant = String((oc.col || {}).filterVal2 || "").trim();
  const lo = new Set(locOwners()); const taken = new Set(inRows.map(x => x.loc).filter(Boolean));
  const nextLoc = type => { const c = emptyLocs(type).filter(x => !taken.has(x)); if (!c.length) return ""; taken.add(c[0]); return c[0]; };
  await loadLotB(owner); const add = []; let noLoc = 0, otherWh = 0, inZr = 0; ZRC[owner] = undefined; const prt = await zrPrinted(owner); const pd = prt ? prt.slice(0, 10) : ""; const zin = pd ? await zrInMap(owner) : {};
  all.slice(fd.hi + 1).forEach(r => { if (!fd.isIn(r)) return;
    if (whWant && ix.wh >= 0) { const w = String(r[ix.wh] ?? "").trim(); if (w && !whWant.split(/[,、]/).map(x => x.trim()).includes(w)) { otherWh++; return; } }
    const raw = String(r[ix.item] ?? "").trim() || (ix.item2 >= 0 ? String(r[ix.item2] ?? "").trim() : ""); let q = Engine.num(r[ix.cs]);
    if (fd.kind === "入荷予定" && ix.bara >= 0 && ix.irime >= 0) { const b = Engine.num(r[ix.bara]), ir = Engine.num(r[ix.irime]); if (b > 0 && ir > 0) q = Math.round((q + b / ir) * 1000) / 1000; }
    if (!raw || !(q > 0)) return;
    const d0 = normDate(ix.date >= 0 ? r[ix.date] : "") || normDate(ix.date2 >= 0 ? r[ix.date2] : "");
    const item = resolveItem(owner, raw), lot = ix.lot >= 0 ? String(r[ix.lot] ?? "").trim() : "", bbd = (ix.bbd >= 0 ? normDate(r[ix.bbd]) : "") || bbdFor(owner, item, lot) || ((stockRows().find(x => x.owner === owner && x.item === item && lot && lotKey(x.lot) === lotKey(lot) && x.bbd) || {}).bbd || "");
    const date = normDate(ix.date >= 0 ? r[ix.date] : "") || normDate(ix.date2 >= 0 ? r[ix.date2] : "");
    if (zrHasIn(pd, zin, item, lot, q, d0)) { inZr++; return; }
    const base = { owner, item, bbd, date, lot };
    if (!lo.has(owner)) { add.push({ ...base, qty: String(q), loc: "" }); return; }
    // 同じ商品・同じロットがすでに置いてある番地があれば、そこへ（無ければ空き番地）
    const same = stockRows().find(x => x.owner === owner && x.item === item && lot && lotKey(x.lot) === lotKey(lot) && x.loc);
    let l = same ? same.loc : ""; if (!l && LOC.locs.length) { const pl = plOf(owner, item); l = nextLoc(pl > 0 && q < pl ? "端数" : "PL"); if (!l) noLoc++; }
    add.push({ ...base, qty: String(q), loc: l }); });
  if (!add.length) { if (!opt.quiet) toast(`${file.name}：登録する入庫の行がありません${inZr ? `（在庫表（出力 ${prt}）にもう入っている ${inZr}行は除きました）` : ""}${otherWh ? `（ほかの倉庫の行 ${otherWh}件は除きました）` : ""}`, !!otherWh && !inZr); return 0; }
  inRows = inRows.filter(r => r.item || r.qty).concat(add);
  const cs = add.reduce((a, r) => a + Engine.num(r.qty), 0); const nb = add.filter(r => !r.bbd).length;
  const msg = `${owner}の${fd.kind || "入庫データ"}：${add.length}行・${N(cs)}ケースを入庫の表に入れました。${inZr ? `在庫表（出力 ${prt}）にもう入っている ${inZr}行は除きました。` : ""}${otherWh ? `ほかの倉庫の行 ${otherWh}件は除きました。` : ""}${nb ? `賞味期限が分からないロット ${nb}行（出荷データの期限日で後から自動で入ります。分かれば入力してください）。` : ""}${noLoc ? `空き番地が足りない行 ${noLoc}件。` : ""}確かめて「入庫を登録」を押してください`;
  if (opt.stay) { toast(msg + "（在庫 → 入庫の画面）", !!noLoc); return add.length; }
  lsub = "in"; S.tab = "loc"; toast(msg, !!noLoc); render(); return add.length;
}

/* ===== 大塚の在庫表（棚卸業務指示書PDF）を読み込み、配送日の出荷後の在庫を同じ形で印刷 ===== */
async function pdfTextItems(buf) {
  const u8 = new Uint8Array(buf); const pages = [];
  const find = (pat, from) => { outer: for (let i = from; i <= u8.length - pat.length; i++) { for (let j = 0; j < pat.length; j++) if (u8[i + j] !== pat.charCodeAt(j)) continue outer; return i; } return -1; };
  const inflate = async bytes => { const ds = new DecompressionStream("deflate"); const out = new Response(new Blob([bytes]).stream().pipeThrough(ds)); return new Uint8Array(await out.arrayBuffer()); };
  let i = 0;
  while ((i = find("stream", i)) >= 0) {
    let st = i + 6; if (u8[st] === 13) st++; if (u8[st] === 10) st++; const en = find("endstream", st); if (en < 0) break;
    let e2 = en; while (e2 > st && (u8[e2 - 1] === 10 || u8[e2 - 1] === 13)) e2--; let t = null; try { t = await inflate(u8.subarray(st, e2)); } catch (e) { t = null; }
    i = en + 9; if (!t) continue;
    let s = ""; for (let k = 0; k < t.length; k += 8192) s += String.fromCharCode.apply(null, t.subarray(k, k + 8192));
    if (!s.includes(" Td [(")) continue;
    const unesc = x => { const out = []; for (let k = 0; k < x.length; k++) { const c = x[k]; if (c !== "\\") { out.push(c.charCodeAt(0) & 255); continue; } const n = x[k + 1];
        if ("nrtbf".includes(n)) { out.push({ n: 10, r: 13, t: 9, b: 8, f: 12 }[n]); k++; } else if (/\d/.test(n)) { let o = ""; let j = k + 1; while (j < x.length && o.length < 3 && /\d/.test(x[j])) o += x[j++]; out.push(parseInt(o, 8) & 255); k = j - 1; } else { out.push(n.charCodeAt(0) & 255); k++; } } return out; };
    const items = []; let font = "F1"; const re = /\/F(\d+) [\d.]+ Tf|([\d.]+) ([\d.]+) Td \[\(((?:\\.|[^\\)])*)\)\] TJ/g; let m;
    while ((m = re.exec(s))) { if (m[1]) { font = "F" + m[1]; continue; } const b = unesc(m[4]); let txt = "";
      if (font === "F1") txt = String.fromCharCode(...b); else for (let k = 0; k + 1 < b.length; k += 2) txt += String.fromCharCode((b[k] << 8) | b[k + 1]);
      items.push({ x: +m[2], y: +m[3], t: txt.replace(/\u0000/g, "") }); }
    pages.push(items);
  }
  return pages;
}
async function parseZaiPdf(buf) {
  const pages = await pdfTextItems(buf); const meta = {}; const items = []; let cur = null, last = null;
  const colOf = x => x < 262 ? "prev" : x < 314 ? "in" : x < 365 ? "out" : x < 416 ? "stock" : x < 470 ? "pl" : x < 510 ? "k" : "s";
  pages.forEach(its => {
    its.forEach(o => { if (o.x < 30 && /棚卸日|倉庫|荷主|フロア/.test(o.t)) o.lab = o.t; const pm = !meta.printed && o.y > 780 && o.t.match(/(\d{4})\/(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})/); if (pm) meta.printed = `${pm[1]}-${pm[2]}-${pm[3]} ${pm[4]}:${pm[5]}`; });
    const lab = {}; its.filter(o => o.lab).forEach(o => lab[Math.round(o.y)] = o.lab);
    its.filter(o => o.x > 105 && o.x < 200 && lab[Math.round(o.y)]).forEach(o => { const k = lab[Math.round(o.y)]; if (/棚卸日/.test(k)) meta.date = o.t.trim(); else if (/倉庫/.test(k)) meta.wh = o.t.trim(); else if (/荷主/.test(k)) meta.owner = o.t.trim(); else meta.zone = o.t.trim(); });
    const body = its.filter(o => o.y < 680);
    const rows = {}; body.forEach(o => { if (Math.abs(o.x - 49.6) < 3 || /品\s*目\s*計/.test(o.t)) { const k = Math.round(o.y * 10); rows[k] = rows[k] || { y: o.y, cells: [] }; } });
    const ys = Object.values(rows).sort((a, b) => b.y - a.y);
    body.forEach(o => { const r = ys.find(r => Math.abs(r.y - o.y) <= 5.2); if (r) r.cells.push(o); });
    ys.forEach(r => { const at = x => r.cells.find(c => Math.abs(c.x - x) < 3); const c0 = at(49.6); const num = (col, lower) => { const c = r.cells.find(c => c.x > 230 && colOf(c.x) === col && (lower ? c.y < r.y - 1 : c.y > r.y + 1) && c.t.trim()); return c ? Engine.num(c.t) : 0; };
      if (c0 && /^\d{3,}$/.test(c0.t.trim())) { const g = x0 => (r.cells.find(c => Math.abs(c.x - x0) < 3) || {}).t || "";
        const irime = r.cells.find(c => c.x > 235 && c.x < 262 && /\d/.test(c.t)); cur = { code: c0.t.trim(), ryaku: g(134.6).trim(), irime: irime ? Engine.num(irime.t) : "", kikaku: (r.cells.find(c => c.x > 262 && c.x < 340) || {}).t || "", name: (r.cells.find(c => c.x >= 340) || {}).t || "", lots: [] }; items.push(cur); return; }
      if (c0 && cur) { const lot = (at(134.6) || {}).t || ""; cur.lots.push({ loc: c0.t.trim(), lot: lot.trim(), prev: num("prev"), prevB: num("prev", 1), in: num("in"), inB: num("in", 1), out: num("out"), outB: num("out", 1), stock: num("stock"), stockB: num("stock", 1), pl: num("pl"), plRest: num("pl", 1) }); } }); });
  if (!items.length) throw new Error("在庫表の行が読み取れませんでした（棚卸業務指示書のPDFを選んでください）");
  return { meta, items };
}
async function importZaiPdf(file, quiet) {
  try { busy(true, "在庫表を読み込み中"); const rep = await parseZaiPdf(await file.arrayBuffer()); const owner = "大塚";
    if (!locOwners().includes(owner)) throw new Error("大塚が番地在庫の対象になっていません");
    await loadLoc(true); await loadLotB(owner); const today = todayIso(); const rows = [];
    rep.items.forEach(it => { const item = resolveItem(owner, it.code); it.item = item; it.lots.forEach(l => { if (!(l.stock > 0)) return; rows.push([lotId(), item, /^Z+(-Z+)*$/.test(l.loc) ? "" : l.loc, l.stock, bbdFor(owner, item, l.lot), today, l.lot, l.stockB || 0]); }); });
    const cs = rows.reduce((a, r) => a + r[3], 0); busy(false);
    if (!quiet && !await ask(`大塚の在庫表（${rep.meta.date || ""} ${rep.meta.wh || ""}）\n${rep.items.length}品目・${rows.length}ロット・${N(cs)}ケース を読み込み、大塚の番地在庫をこの内容に置き換えます。`, "置き換える")) return;
    busy(true, "在庫を保存中"); LOC.stock[owner] = rows; await saveStock(owner);
    await DB.set("zairep", "o" + ownerIdx(owner), { meta: rep.meta, items: rep.items, file: file.name, at: new Date().toISOString() });
    await logMoves(rows.map(r => [new Date().toISOString(), "棚卸", owner, r[1], r[2], r[3], r[4], file.name]));
    ZRC[owner] = undefined; const re = await zrReapply(owner, rep.meta.printed);
    toast(`大塚の在庫表を読み込みました（${rep.meta.date || ""}${rep.meta.printed ? "・出力 " + rep.meta.printed : ""} ${rep.items.length}品目・${rows.length}ロット・${N(cs)}ケース）。大塚の番地在庫を置き換えました${re.after.length ? `。在庫表より後の配送日で確定済みの出荷（${re.after.map(shortDate).join("・")}）${N(re.qty)}ケースを引き直しました` : ""}`); render();
  } catch (e) { toast(e.code ? dbErr(e) : (e.message || "読み込めませんでした"), true); } finally { busy(false); }
}
/* 在庫表を読み込んだあと：出力日以前の確定済みの日は「在庫表に反映済み」に、出力日より後の確定済みの日は出荷をもう一度引く */
async function zrReapply(owner, printed) {
  const res = { after: [], qty: 0 }; if (!printed) return res; const pd = printed.slice(0, 10);
  const base = new Date(pd + "T00:00:00"); const rows = LOC.stock[owner] || []; let changed = false;
  for (let k = -14; k <= 14; k++) { const d = isoDate(addDays(base, k)); let day = null; try { day = await DB.get("days", d); } catch (e) {} if (!day || !day.confirmed || !(day.alloc || []).length) continue;
    let mod = false;
    // ロットの記録が無い引き当て（古い確定）は、その日の出荷データのロット（商品ごとの数量）を順に当てる
    const lotQ = {}; if (d > pd && day.alloc.some(a => a[0] === owner && !a[10])) { try { const dr = await DB.get("dayraw", d + "_" + ownerIdx(owner)); ((dr && dr.rows) || []).forEach(x => { const o = {}; RAWF.forEach((k, i) => o[k] = x[i]); if (o.lot && Engine.num(o.qty) > 0) (lotQ[String(o.item)] = lotQ[String(o.item)] || []).push([lotKey(o.lot), Engine.num(o.qty)]); }); } catch (e) {} }
    const out = [];
    day.alloc.forEach(a => { if (a[0] !== owner) { out.push(a); return; }
      if (d <= pd) { if (a[11] !== "済") { a[11] = "済"; mod = true; } out.push(a); return; }
      // 出力日より後：ロットが分かればそのロット、無ければ同じ商品の古い順に引く
      let wants = []; if (a[10]) wants = [[lotKey(a[10]), Engine.num(a[3])]]; else { let n = Engine.num(a[3]); const L = lotQ[String(a[1])] || []; while (n > 0 && L.length) { const q = Math.min(n, L[0][1]); wants.push([L[0][0], q]); L[0][1] -= q; n -= q; if (L[0][1] <= 0) L.shift(); } if (n > 0) wants.push(["", n]); }
      wants.forEach(([want, qty]) => { let need = qty; const cands = rows.filter(r => String(r[1]) === String(a[1]) && Engine.num(r[3]) > 0);
        const pick = (want ? cands.filter(r => lotKey(r[6]) === want) : []).concat(cands.filter(r => !want || lotKey(r[6]) !== want));
        for (const r of pick) { if (need <= 0) break; const q = Math.min(Engine.num(r[3]), need); r[3] = Math.round((Engine.num(r[3]) - q) * 1e4) / 1e4; need -= q; if (q) { const b = a.slice(); b[3] = q; b[6] = r[0]; b[2] = r[2] || ""; b[4] = r[4] || ""; b[10] = r[6] || ""; b[11] = ""; if (want && lotKey(r[6]) !== want) b[7] = "ロット違い"; out.push(b); } }
        if (need > 0) { const b = a.slice(); b[3] = need; b[10] = want; b[11] = ""; out.push(b); }
        res.qty += qty - need; });
      changed = true; mod = true; });
    day.alloc = out;
    if (mod) { const { id, ...doc } = day; await DB.set("days", d, doc); if (S.day && S.date === d) S.day.alloc = day.alloc; if (d > pd) res.after.push(d); } }
  if (changed) { LOC.stock[owner] = rows.filter(r => Engine.num(r[3]) > 0); await saveStock(owner); }
  return res;
}
/* 出荷後の在庫表：今の番地在庫（ロット別）から、この配送日の出荷（引き当て）を引いた在庫を、元の在庫表と同じ形で */
async function zaiAfterHtml() {
  const owner = "大塚"; await loadLoc(true); const rep = (await DB.get("zairep", "o" + ownerIdx(owner))) || { meta: {}, items: [] };
  const conf = !!S.day.confirmed; ZRC[owner] = undefined; const cov = !conf && await zrCovers(owner, S.date); const picks = conf ? (S.day.alloc || []).filter(a => a[0] === owner).map(a => ({ lot: a[6], qty: a[3], item: a[1] })) : dayAlloc().picks.filter(p => p.owner === owner).map(p => ({ lot: p.lot, qty: p.qty, item: p.item }));
  const short = conf ? (S.day.allocShort || []).filter(s => s[0] === owner).map(s => ({ item: s[1], qty: s[2] })) : dayAlloc().short.filter(s => s.owner === owner);
  const outBy = {}; picks.forEach(p => outBy[p.lot] = (outBy[p.lot] || 0) + p.qty);
  const lots = (LOC.stock[owner] || []).map(r => ({ id: r[0], item: String(r[1]), loc: r[2] || "", now: Engine.num(r[3]), bbd: r[4] || "", lot: r[6] || "", bara: Engine.num(r[7]) }));
  if (conf) (S.day.alloc || []).filter(a => a[0] === owner).forEach(a => { if (!lots.some(l => l.id === a[6])) lots.push({ id: a[6], item: String(a[1]), loc: a[2] || "", now: 0, bbd: a[4] || "", lot: "", bara: 0 }); });
  const repBy = {}; rep.items.forEach(it => repBy[it.item || resolveItem(owner, it.code)] = it);
  const items = {}; lots.forEach(l => (items[l.item] = items[l.item] || []).push(l));
  const order = Object.keys(items).sort((a, b) => { const A = repBy[a], B = repBy[b]; return String(A ? A.code : a).localeCompare(String(B ? B.code : b), "ja", { numeric: true }); });
  const nm = it => { const p = prodOf(owner, it); return p ? Engine.t(p[2]) : ""; };
  const cell = (v, b) => `<td class="r">${v ? N(v) : ""}<span class="b2">${b ? N(b) : ""}</span></td>`;
  let tq = 0, to = 0;
  const body = order.map(it => { const R = repBy[it] || {}; const pl = plOf(owner, it); const ls = items[it].sort((a, b) => (a.bbd || "9").localeCompare(b.bbd || "9") || a.lot.localeCompare(b.lot));
    let sp = 0, so = 0, sa = 0, sB = 0;
    const rows = ls.map(l => { const out = outBy[l.id] || 0; const before = conf || cov ? l.now + out : l.now; const after = before - out; sp += before; so += out; sa += after; sB += l.bara;
      return `<tr><td></td><td class="mono">${esc(l.loc || "ZZ-ZZ-ZZ-ZZ")}</td><td class="mono">${esc(l.lot || l.bbd)}</td>${cell(before, l.bara)}${cell(0, 0)}<td class="r out">${out ? N(out) : ""}<span class="b2"></span></td>${cell(after, l.bara)}<td class="r">${pl && after >= pl ? N(Math.floor(after / pl)) : ""}<span class="b2">${pl ? (after % pl ? N(after % pl) : "") : ""}</span></td><td></td><td></td></tr>`; }).join("");
    tq += sa; to += so;
    return `<tr class="ih"><td></td><td class="mono">${esc(R.code || it)}</td><td>${esc(R.ryaku || "")}</td><td class="r">${esc(String(R.irime || ""))}</td><td colspan="2">${esc(R.kikaku || "")}</td><td colspan="4" style="white-space:nowrap;overflow:hidden">${esc(R.name || nm(it))}</td></tr>${rows}
      <tr class="tot"><td></td><td colspan="2" class="c">品　　目　　計</td>${cell(sp, sB)}${cell(0, 0)}<td class="r out">${so ? N(so) : ""}<span class="b2"></span></td>${cell(sa, sB)}<td class="r">${pl && sa >= pl ? N(Math.floor(sa / pl)) : ""}<span class="b2">${pl && sa % pl ? N(sa % pl) : ""}</span></td><td></td><td></td></tr>`; }).join("");
  const m = rep.meta || {}; const now = new Date(); const ts = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getDate()).padStart(2, "0")}  ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return `<section class="pg"><div class="hd"><div><div class="who">在庫表（${shortDate(S.date)}着 出荷後）</div>
      <div class="zmeta">元の在庫表（棚卸日）：${esc(m.date || "—")}<br>倉庫：${esc(m.wh || "")}<br>荷主：${esc(m.owner || "大塚")}<br>出庫：${shortDate(S.date)}着の大塚の出荷 ${N(to)}ケース${conf ? "（出荷確定済み）" : "（配車の引き当てから計算）"}</div></div>
      <div><div class="meta" style="text-align:right">${ts}</div><table class="zbox"><tr><td>報告者</td><td></td></tr><tr><td>確認者</td><td></td></tr><tr><td>承認者</td><td></td></tr></table><div class="meta" style="text-align:right">上 : 梱数　/　下 : 端数</div></div></div>
    <table class="zr" style="table-layout:fixed;width:100%"><colgroup><col style="width:6mm"><col style="width:30mm"><col style="width:26mm"><col style="width:16mm"><col style="width:16mm"><col style="width:16mm"><col style="width:16mm"><col style="width:16mm"><col style="width:9mm"><col style="width:9mm"></colgroup><thead><tr><th></th><th>外装商品CD</th><th>電略</th><th class="r">入目</th><th colspan="2">規格</th><th colspan="4">商品名</th></tr>
      <tr><th>未</th><th>ロケーション</th><th>ロット</th><th class="r">前残</th><th class="r">入庫</th><th class="r">出庫</th><th class="r">在庫</th><th class="r">PL</th><th class="c">K</th><th class="c">S</th></tr></thead>
    <tbody>${body}</tbody><tfoot><tr class="tot"><td></td><td colspan="5">合計 ${order.length}品目</td><td class="r">${N(to)}</td><td class="r">${N(tq)}</td><td colspan="2"></td></tr></tfoot></table>
    ${short.length ? `<h2>在庫が足りない出荷</h2><table class="zr"><thead><tr><th>商品CD</th><th>商品名</th><th class="r">不足ケース</th></tr></thead><tbody>${short.map(x => `<tr><td class="mono">${esc(x.item)}</td><td>${esc(nm(x.item))}</td><td class="r">${N(x.qty)}</td></tr>`).join("")}</tbody></table>` : ""}</section>`;
}
async function zaiAfterPdf() {
  try { busy(true, "在庫表を作成中"); if (!S.lines.length) toast("この配送日の取込データがありません。出荷なしとして作ります"); const html = await zaiAfterHtml(); busy(false);
    await prPdf({ html, name: `大塚在庫表_${S.date.replace(/-/g, "")}着出荷後.pdf` }); } catch (e) { busy(false); toast(e.message || "作れませんでした", true); }
}

/* ===== 商品の入出庫履歴：商品コードを入れると、入庫・出庫・棚卸・調整・出荷実績を日付順に ===== */
const HIST = { owner: "", q: "", res: null, busy: false };
DB.all = async col => { const q = await S.db.collection(col).limit(1000).get(); return q.docs.map(d => ({ id: d.id, ...clone(d.data()) })); };
function histItem(owner, q) { const t = String(q || "").trim(); if (!t) return null; const it = resolveItem(owner, t); if (prodOf(owner, it)) return it;
  const p = S.products.find(p => p[0] === owner && (Engine.t(p[2]).includes(t) || String(p[1]).includes(t))); return p ? String(p[1]) : it; }
async function runHist() {
  const owner = HIST.owner || S.cfg.owners[0].name; const item = histItem(owner, HIST.q); if (!item) return toast("商品コードか商品名を入れてください", true);
  HIST.busy = true; render();
  try { await loadLoc(true); const lo = new Set(locOwners()); const ev = [];
    (await DB.all("moves")).forEach(d => (d.rows || []).forEach(r => { if (r[2] !== owner || String(r[3]) !== item) return; ev.push({ ts: r[0], date: String(r[0]).slice(0, 10), kind: r[1], qty: Engine.num(r[5]), loc: r[4] || "", bbd: r[6] || "", note: r[7] || "" }); }));
    // 大塚の在庫表（棚卸業務指示書）にある、棚卸日から出力時までの入庫・出庫
    try { const zr = await DB.get("zairep", "o" + ownerIdx(owner)); if (zr) (zr.items || []).filter(it => (it.item || resolveItem(owner, it.code)) === item).forEach(it => it.lots.forEach(l => {
      const at = String(zr.at || ""); const lab = `在庫表（棚卸日 ${(zr.meta || {}).date || ""}〜出力時）ロット ${l.lot}`;
      if (l.in) ev.push({ ts: at, date: at.slice(0, 10), kind: "入庫（大塚システム）", qty: l.in, loc: "", bbd: bbdFor(owner, it.item || "", l.lot), note: lab });
      if (l.out) ev.push({ ts: at, date: at.slice(0, 10), kind: "出庫（大塚システム）", qty: -l.out, loc: "", bbd: bbdFor(owner, it.item || "", l.lot), note: lab }); })); } catch (e) {}
    // 番地在庫を使わない荷主（サンヨーなど）は、出荷実績を出庫として出す
    if (!lo.has(owner)) { const oi = S.cfg.owners.findIndex(o => o.name === owner); (await DB.all("actual")).forEach(d => { if (d.owner !== owner) return; const F = ACTF; (d.lines || []).forEach(a => { const o = {}; F.forEach((k, i) => o[k] = a[i]); if (String(o.item) !== item) return; ev.push({ ts: d.date + "T12:00", date: d.date, kind: "出荷（実績）", qty: -Engine.num(o.qty), loc: "", bbd: "", note: `${baseDest(o.dest)}${o.who ? "・" + o.who : ""}` }); }); }); }
    // 今の配送日の予定（未確定の引き当て）
    if (!S.day.confirmed && S.lines.length) { if (lo.has(owner)) dayAlloc().picks.filter(p => p.owner === owner && p.item === item).forEach(p => ev.push({ ts: S.date + "T23:59", date: S.date, kind: "出庫予定（未確定）", qty: -p.qty, loc: p.loc, bbd: p.bbd, note: `${baseDest(p.dest)}${p.who ? "・" + p.who : ""}`, plan: true }));
      else S.lines.filter(l => l.owner === owner && l.item === item).forEach(l => ev.push({ ts: S.date + "T23:59", date: S.date, kind: "出荷予定（未確定）", qty: -l.qty, loc: "", bbd: "", note: `${baseDest(l.destOrig || l.dest)}${l.who ? "・" + l.who : ""}`, plan: true })); }
    ev.sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
    const lots = (LOC.stock[owner] || []).filter(r => String(r[1]) === item).map(r => ({ loc: r[2] || "", qty: Engine.num(r[3]), bbd: r[4] || "", lot: r[6] || "", inD: r[5] || "" })).sort((a, b) => (a.bbd || "9").localeCompare(b.bbd || "9"));
    HIST.res = { owner, item, name: nameOf(owner, item), ev, lots, loc: lo.has(owner) };
  } catch (e) { toast(dbErr(e), true); } finally { HIST.busy = false; render(); }
}
function vHist() {
  if (!HIST.owner) HIST.owner = locOwners()[0] || S.cfg.owners[0].name; const R = HIST.res;
  const plist = `<datalist id="hist-pl">${S.products.filter(p => p[0] === HIST.owner).slice(0, 1500).map(p => `<option value="${esc(p[1])}">${esc(p[2])}</option>`).join("")}</datalist>`;
  const form = `<section class="panel"><h2>商品の入出庫履歴</h2><div class="btns"><label>荷主 <select data-hist="owner">${S.cfg.owners.map(o => `<option${o.name === HIST.owner ? " selected" : ""}>${esc(o.name)}</option>`).join("")}</select></label>
    <input id="hist-q" list="hist-pl" data-hist="q" value="${esc(HIST.q)}" placeholder="商品CD（大塚は4桁の商品コードでも可）・商品名" style="min-width:18rem" aria-label="商品コード"><button class="primary" data-act="histGo">${HIST.busy ? "検索中…" : "履歴を見る"}</button></div>${plist}
    <p class="hint">入庫（画面・入庫データ）、出庫（出荷確定の引き当て）、棚卸（在庫表の読込）、在庫の修正、出荷確定の取消を日付の新しい順に出します。番地在庫を使わない荷主は出荷実績を出庫として出します。今の配送日でまだ確定していない分は「予定」として一番上に出ます。</p></section>`;
  if (!R) return form;
  const now = R.lots.reduce((a, l) => a + l.qty, 0); const fmtTs = t => String(t).replace("T", " ").slice(0, 16);
  const kcls = k => /入庫|取消/.test(k) ? "p-ok" : /予定/.test(k) ? "p-warn" : /出/.test(k) ? "p-bad" : "";
  return form + `<section class="panel"><div class="row-between"><h2>${esc(R.item)}　${esc(R.name || "（商品マスタに無い）")}<span class="meta">　${esc(R.owner)}</span></h2>${R.loc ? `<span class="mono b">今の在庫 ${N(now)}ケース</span>` : ""}</div>
    ${R.loc && R.lots.length ? `<div class="tw"><table class="tbl"><thead><tr><th>番地</th><th>ロット</th><th>賞味期限</th><th>入庫日</th><th class="r">ケース</th></tr></thead><tbody>${R.lots.map(l => `<tr><td class="mono">${esc(l.loc || "未割付")}</td><td class="mono">${esc(l.lot)}</td><td class="mono">${esc(l.bbd)}</td><td class="mono meta">${esc(l.inD)}</td><td class="r mono">${N(l.qty)}</td></tr>`).join("")}</tbody></table></div>` : ""}
    <h2 style="margin-top:14px">履歴 <span class="count">${R.ev.length}</span></h2>
    ${R.ev.length ? `<div class="tw grid"><table class="tbl"><thead><tr><th>日時</th><th>区分</th><th class="r">増減ケース</th><th>番地</th><th>賞味期限</th><th>届先・メモ</th></tr></thead><tbody>${R.ev.map(e => `<tr${e.plan ? ' class="hl"' : ""}><td class="mono">${esc(e.plan ? e.date + "（予定）" : fmtTs(e.ts))}</td><td><span class="pill ${kcls(e.kind)}">${esc(e.kind)}</span></td><td class="r mono b">${e.qty > 0 ? "+" : ""}${N(e.qty)}</td><td class="mono">${esc(e.loc)}</td><td class="mono">${esc(e.bbd)}</td><td>${esc(e.note)}</td></tr>`).join("")}</tbody></table></div>` : "<p>履歴はまだありません。</p>"}
    <div class="btns"><button data-act="histXls">Excelで保存</button></div></section>`;
}
document.addEventListener("change", e => { const el = e.target; if (!el.dataset || !el.dataset.hist) return; HIST[el.dataset.hist] = el.value; if (el.dataset.hist === "owner") { HIST.res = null; render(); } });
document.addEventListener("input", e => { const el = e.target; if (el.dataset && el.dataset.hist === "q") HIST.q = el.value; });
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "hist-q") { HIST.q = e.target.value; runHist(); } });
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "histGo") { const i = $("#hist-q"); if (i) HIST.q = i.value; runHist(); }
  if (b.dataset.act === "histXls" && HIST.res) { const R = HIST.res; saveXlsx(`入出庫履歴_${R.owner}_${R.item}.xlsx`, [{ name: "履歴", cols: [18, 16, 10, 14, 12, 40], rows: [[`${R.owner} ${R.item} ${R.name}`], ["日時", "区分", "増減ケース", "番地", "賞味期限", "届先・メモ"]].concat(R.ev.map(e => [e.plan ? e.date + "（予定）" : String(e.ts).replace("T", " ").slice(0, 16), e.kind, e.qty, e.loc, e.bbd, baseDest(e.note)])) }]); }
});

