/* ===== 画面 ===== */
const TABS = [["import", "取込"], ["dispatch", "配車"], ["load", "積込明細"], ["loc", "番地在庫"], ["actual", "出荷実績"], ["inv", "在庫"], ["bill", "請求"], ["master", "マスタ・設定"]];
const OWNER_CLR = ["var(--o1)", "var(--o2)", "var(--o3)", "var(--o4)"];
const ownerColor = name => OWNER_CLR[Math.max(0, S.cfg.owners.findIndex(o => o.name === name)) % 4];
const vColor = id => `var(--c${(id % 8) + 1})`;

function render() {
  document.querySelectorAll("#tabs button").forEach(b => b.setAttribute("aria-current", b.dataset.tab === S.tab ? "page" : "false"));
  $("#date").value = S.date;
  const dayTabs = ["import", "dispatch", "load", "loc"].includes(S.tab);
  $("#dateBox").hidden = !dayTabs; $("#monthBox").hidden = !["actual", "inv", "bill"].includes(S.tab);
  $("#month").value = S.month;
  const st = $("#dayState");
  st.innerHTML = S.day && S.day.confirmed ? '<span class="pill p-ok">出荷確定済み</span>' : (S.lines.length ? '<span class="pill p-warn">未確定</span>' : "");
  const v = { import: vImport, dispatch: vDispatch, load: vLoad, loc: vLoc, actual: vActual, inv: vInv, bill: vBill, master: vMaster }[S.tab];
  const keep = {}; document.querySelectorAll("#board, .lane-b").forEach(el => { if (el.id) keep[el.id] = [el.scrollLeft, el.scrollTop]; });
  $("#view").innerHTML = v();
  Object.entries(keep).forEach(([id, [l, t]]) => { const el = document.getElementById(id); if (el) { el.scrollLeft = l; el.scrollTop = t; } });
  if (S.tab === "dispatch") drawMap();
}

/* ---------- 取込 ---------- */
function vImport() {
  if (!S.cfg.owners.length) return emptyMasters();
  const by = {}; S.lines.forEach(l => { const b = by[l.owner] || (by[l.owner] = { n: 0, qty: 0, sai: 0, kg: 0, fee: 0, own: 0, chk: 0 }); b.n++; b.qty += l.qty; b.sai += l.sai; b.kg += l.weight; b.fee += l.fee; b.own += l.own; if (l.check) b.chk++; });
  const cards = S.cfg.owners.map(o => { const f = (S.day.files || {})[o.name]; const b = by[o.name];
    return `<div class="drop" data-owner="${esc(o.name)}" style="--oc:${ownerColor(o.name)}">
      <div class="drop-h"><b>${esc(o.name)}</b>${f ? `<span class="meta">${esc(f.name)}</span>` : '<span class="meta">未取込</span>'}</div>
      ${b ? `<div class="kv"><span>${N(b.n)}行</span><span>${N(b.qty)}ケース</span><span>${N(KZ(b.sai), 1)}換算</span><span>${N(b.kg)}kg</span><span>${yen(b.fee)}</span></div>
        ${b.chk ? `<div class="warn-line">確認が必要な行 ${b.chk}件</div>` : ""}${b.n - b.own ? `<div class="meta">業者割当で幹線へ ${b.n - b.own}行</div>` : ""}` : `<p class="meta">ここにファイルをドロップ、または選択</p>`}
      <div class="btns"><label class="btn file">ファイルを選ぶ<input type="file" accept=".csv,.txt,.xlsx,.xls,.xlsm" data-file="${esc(o.name)}" hidden></label>${f ? `<button data-act="clearOwner" data-owner="${esc(o.name)}">取消</button>` : ""}</div>
    </div>`; }).join("") + (locOwners().includes("大塚") ? `<div class="drop drop-zai" style="--oc:${ownerColor("大塚")}">
      <div class="drop-h"><b>大塚 在庫表（PDF）・入庫データ</b><span class="meta">棚卸業務指示書／入出庫CSV</span></div>
      <p class="meta">在庫表のPDFをドロップすると、大塚の番地在庫を置き換えます。入出庫データ（CSV）をドロップすると、入庫の行を「入庫の表」に入れます（登録は在庫の画面で）。出荷後の在庫表は「番地在庫 → 入庫・棚卸」から出せます。</p>
      <div class="btns"><label class="btn file">PDFを選ぶ<input type="file" accept=".pdf" data-zaipdf hidden></label><label class="btn file">入庫データを選ぶ<input type="file" accept=".csv,.txt,.xlsx,.xls" data-infile hidden></label></div></div>` : "");
  const chk = S.lines.filter(l => l.check);
  const chkTbl = chk.length ? `<section class="panel"><h2>確認が必要な行 <span class="count">${chk.length}</span></h2><div class="tw"><table class="tbl"><thead><tr><th>荷主</th><th>内容</th><th>店舗CD</th><th>届先</th><th>商品CD</th><th>商品名</th><th class="r">数量</th></tr></thead><tbody>
    ${chk.slice(0, 300).map(l => `<tr><td><span class="otag" style="--oc:${ownerColor(l.owner)}">${esc(l.owner)}</span></td><td><span class="pill p-bad">${esc(l.check)}</span></td><td class="mono">${esc(l.store)}</td><td>${esc(l.dest)}</td><td class="mono">${esc(l.item)}</td><td>${esc(l.itemName)}</td><td class="r mono">${N(l.qty)}</td></tr>`).join("")}
    </tbody></table></div><p class="hint">店舗未登録・商品未登録は「マスタ・設定」で追加すると、取込し直さなくても計算に反映されます。</p></section>` : (S.lines.length ? `<p class="okline">確認が必要な行はありません。</p>` : "");
  return `<section class="intro"><h1>${fmtDate(S.date)} 配送の取込</h1><p>サンヨー（着日）・大塚（納品日）はデータの配送日の日に自動で入ります。配送日の列が無い荷主は、上で選んだ配送日に入ります。各社のCSV（またはExcel）をここにドロップします。何社分まとめてドロップしても、ファイル名から荷主を判断します（判断できないときは各社の枠へ）。</p></section>
    <div class="drops" id="drops">${cards}</div>
    ${S.lines.length ? `<div class="next"><span>${N(S.dels.length)}届先・${N(KZ(S.dels.reduce((a, d) => a + d.sai, 0)), 0)}換算</span><button class="primary" data-go="dispatch">配車へ進む</button></div>` : ""}
    ${chkTbl}`;
}
function emptyMasters() { return `<section class="panel empty"><h2>マスタがまだありません</h2><p>「マスタ・設定」→「Excelから読み込む」で、今お使いの在庫・配車・請求SYSのExcelを選ぶと、荷主設定・店舗・商品・車両・単価・タリフをまとめて取り込みます。</p><button class="primary" data-go="master">マスタ・設定へ</button></section>`; }
const fmtDate = s => { const d = new Date(s + "T00:00:00"); return `${d.getMonth() + 1}月${d.getDate()}日（${"日月火水木金土"[d.getDay()]}）`; };

/* ---------- 配車：board.js ---------- */
function tile(k, v, alert) { return `<div class="tile${alert ? " alert" : ""}"><div class="k">${k}</div><div class="v">${v}</div></div>`; }
/* ルート図：市区町村の位置を背景に描き、箱と連動させる */
let mapWho = "";
const gmapsDir = pts => "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=" + pts[0].lat + "," + pts[0].lng + "&destination=" + pts[pts.length - 1].lat + "," + pts[pts.length - 1].lng + (pts.length > 2 ? "&waypoints=" + pts.slice(1, -1).map(p => p.lat + "," + p.lng).join("%7C") : "");
function routeLinks(r) { // Googleマップは経由地9か所までなので分けてリンクする
  const dpt = { lat: +S.cfg.dispatch.depotLat, lng: +S.cfg.dispatch.depotLng }; const pts = [dpt].concat(r.order.map(i => S.dels[i]).filter(d => d.lat != null), [dpt]);
  const out = []; for (let s = 0; s < pts.length - 1; s += 10) { const seg = pts.slice(s, Math.min(pts.length, s + 11)); out.push({ url: gmapsDir(seg), label: pts.length > 11 ? `${s + 1}〜${Math.min(pts.length - 2, s + 10)}件目` : "ルート" }); }
  return out;
}
function drawMap() {
  MapView.draw();
  const all = Object.values(S.routes);
  $("#legend").innerHTML = `<button class="chip" data-mapwho="" aria-pressed="${!mapWho}">すべて</button>` + all.map(r => `<button class="chip" data-mapwho="${esc(r.v.driver)}" aria-pressed="${mapWho === r.v.driver}"><i class="sw" style="background:${vColor(r.v.id)}"></i>${esc(r.v.driver)}</button>`).join("") + `<button class="chip" data-mapwho="__un" aria-pressed="${mapWho === "__un"}"><i class="sw dash"></i>未配車</button>`
    + (mapWho && S.routes[mapWho] ? routeLinks(S.routes[mapWho]).map(l => `<a class="btn" href="${l.url}" target="_blank" rel="noopener">Googleマップで${esc(mapWho)}の${esc(l.label)}を開く</a>`).join("") : "");
}
/* ---------- 積込明細 ---------- */
let loadWho = "";
function loadList(who) {
  let order;
  const r = S.routes[who];
  if (r) order = r.order.map(i => S.dels[i].dest);
  else order = S.dels.filter(d => d.dec.who === who).map(d => d.dest).concat([...new Set(S.lines.filter(l => l.assign === who).map(l => l.dest))]);
  if (!who) order = S.dels.filter(d => !d.dec.who).map(d => d.dest);
  const seen = new Set(); order = order.filter(x => !seen.has(x) && seen.add(x));
  return order.map((dest, n) => ({ dest, n: n + 1, lines: S.lines.filter(l => l.dest === dest && (who ? (l.assign ? l.assign === who : l.who === who) : !l.who)) })).filter(g => g.lines.length);
}
function vLoad() {
  if (!S.lines.length) return `<section class="panel empty"><h2>${fmtDate(S.date)} 配送の取込データがありません</h2><button class="primary" data-go="import">取込へ</button></section>`;
  const whos = [...new Set(S.lines.map(l => l.who))].filter(Boolean);
  const own = ownVehicles().map(v => v.driver).filter(w => whos.includes(w)); const others = whos.filter(w => !own.includes(w));
  if (!loadWho || (loadWho !== "__un" && !whos.includes(loadWho))) loadWho = own[0] || others[0] || "__un";
  const who = loadWho === "__un" ? "" : loadWho;
  const groups = loadList(who); const v = vehByDriver(who);
  const tq = groups.reduce((a, g) => a + g.lines.reduce((b, l) => b + l.qty, 0), 0), ts = groups.reduce((a, g) => a + g.lines.reduce((b, l) => b + l.sai, 0), 0), tk = groups.reduce((a, g) => a + g.lines.reduce((b, l) => b + l.weight, 0), 0);
  const chip = w => `<button class="chip" aria-pressed="${loadWho === w}" data-loadwho="${esc(w)}">${w === "__un" ? "未配車" : esc(w)}</button>`;
  return `<section class="intro row-between"><div><h1>積込明細</h1><p>${fmtDate(S.date)}・届先の配送順に、荷主別の商品と数量を並べます。</p></div><div class="btns"><button data-act="xlsLoad">このドライバー分をExcelで保存</button><button data-act="xlsLoadAll">全員分をExcelで保存</button></div></section>
    ${vehSummaryTable()}
    <div class="chips">${own.map(chip).join("")}${others.map(chip).join("")}${S.dels.some(d => !d.dec.who) ? chip("__un") : ""}</div>
    <section class="panel"><div class="row-between"><h2>${who ? esc(who) : "未配車"}${v ? `<span class="meta">　${esc(v.type)}・車番 ${esc(v.car)}・${esc(v.company)}</span>` : ""}</h2><span class="mono">${groups.length}届先・${N(tq)}ケース・${N(KZ(ts), 1)}換算・${N(tk)}kg${v && isOwnVeh(v) ? `（積載率 ${N(ts / (vehCap(v) || 1) * 100, 0)}%）` : ""}</span></div>
    ${groups.map(g => `<div class="lg"><div class="lg-h"><span class="seq">${g.n}</span><b>${esc(g.dest)}</b><span class="meta">${esc(g.lines[0].area)} ${esc(g.lines[0].city)}</span><span class="meta">${esc(ownerCases(g.lines))}</span><span class="mono r">${N(g.lines.reduce((a, l) => a + l.qty, 0))}ｹｰｽ・${N(KZ(g.lines.reduce((a, l) => a + l.sai, 0)), 1)}換算</span></div>
      <div class="tw"><table class="tbl"><thead><tr><th>荷主</th><th>商品CD</th><th>商品名</th><th class="r">数量</th><th>単位</th><th class="r">換算</th><th class="r">重量kg</th></tr></thead><tbody>${g.lines.map(l => `<tr><td><span class="otag" style="--oc:${ownerColor(l.owner)}">${esc(l.owner)}</span></td><td class="mono">${esc(l.total ? "" : l.item)}</td><td>${esc(l.itemName)}</td><td class="r mono b">${N(l.qty)}</td><td>${esc(l.unit)}</td><td class="r mono">${N(KZ(l.sai), 1)}</td><td class="r mono">${N(l.weight)}</td></tr>`).join("")}</tbody></table></div></div>`).join("") || '<p class="hint">この車両に積む届先はありません。</p>'}
    </section>`;
}
function ownerCases(ls) { const m = {}; ls.forEach(l => m[l.owner] = (m[l.owner] || 0) + l.qty); return Object.entries(m).map(([o, q]) => `${o} ${N(q)}ｹｰｽ`).join("・"); }
/* その日の車両別集計（自社便・幹線便・未配車） */
function vehSummary() {
  const own = ownVehicles(); const ows = S.cfg.owners.map(o => o.name); const m = new Map();
  const row = w => { if (!m.has(w)) { const v = vehByDriver(w); m.set(w, { who: w, v, own: !!(v && isOwnVeh(v)), dests: new Set(), qty: 0, sai: 0, kg: 0, fee: 0, by: {} }); } return m.get(w); };
  own.forEach(v => row(v.driver));
  S.lines.forEach(l => { const r = row(l.who || ""); r.dests.add(l.dest); r.qty += l.qty; r.sai += l.sai; r.kg += l.weight; r.fee += l.fee; r.by[l.owner] = (r.by[l.owner] || 0) + l.qty; });
  const list = [...m.values()].filter(r => r.who || r.qty);
  list.sort((a, b) => (b.own - a.own) || (!a.who) - (!b.who) || b.sai - a.sai);
  return { list, ows };
}
function vehSummaryTable() {
  const { list, ows } = vehSummary(); const sum = k => list.reduce((a, r) => a + (k === "dests" ? r.dests.size : r[k]), 0);
  return `<section class="panel"><h2>車両別集計（幹線便を含む）</h2><div class="tw"><table class="tbl"><thead><tr><th>車両／幹線</th><th>車種・運送会社</th><th class="r">届先</th><th class="r">ケース</th>${ows.map(o => `<th class="r">${esc(o)}<br>ケース</th>`).join("")}<th class="r">最大換算</th><th class="r">積載換算</th><th class="r">積載率</th><th class="r">残り換算</th><th>判定</th><th class="r">重量kg</th><th class="r">配送料</th></tr></thead><tbody>
    ${list.map(r => { const cap = r.own ? vehCap(r.v) : 0, pct = cap ? r.sai / cap * 100 : null; const jd = !r.who ? "" : !r.sai ? "空車" : !cap ? "OK" : r.sai > cap + 1e-6 ? "超過" : "OK";
      return `<tr${!r.who ? ' class="un"' : ""}><td><button class="linkbtn" data-loadwho="${esc(r.who || "__un")}">${r.who ? esc(r.who) : "未配車"}</button></td><td class="meta">${r.v ? `${esc(r.v.type)}・${esc(r.v.company)}` : r.who ? "幹線・路線" : ""}</td>
        <td class="r mono">${r.dests.size || ""}</td><td class="r mono">${r.qty ? N(r.qty) : ""}</td>${ows.map(o => `<td class="r mono">${r.by[o] ? N(r.by[o]) : ""}</td>`).join("")}
        <td class="r mono">${cap ? N(KZ(cap), 1) : r.who ? "—" : ""}</td><td class="r mono">${r.sai ? N(KZ(r.sai), 1) : ""}</td><td class="r mono${pct > 100 ? " bad" : ""}">${pct == null || !r.sai ? "" : N(pct, 1) + "%"}</td><td class="r mono${cap && r.sai > cap ? " bad" : ""}">${cap ? N(KZ(cap - r.sai), 1) : ""}</td>
        <td>${jd ? `<span class="pill ${jd === "超過" ? "p-bad" : jd === "空車" ? "p-warn" : "p-ok"}">${jd}</span>` : ""}</td><td class="r mono">${r.kg ? N(r.kg) : ""}</td><td class="r mono">${r.fee ? N(r.fee) : ""}</td></tr>`; }).join("")}
    </tbody><tfoot><tr><td>合計</td><td></td><td class="r mono">${N(sum("dests"))}</td><td class="r mono">${N(sum("qty"))}</td>${ows.map(o => `<td class="r mono">${N(list.reduce((a, r) => a + (r.by[o] || 0), 0))}</td>`).join("")}<td></td><td class="r mono">${N(KZ(sum("sai")), 1)}</td><td></td><td></td><td></td><td class="r mono">${N(sum("kg"))}</td><td class="r mono">${N(sum("fee"))}</td></tr></tfoot></table></div>
    <p class="hint">配車は換算で数えます（才数 ÷ ${N(Engine.num(S.cfg.general.kanzanSai), 2)}）。最大換算は車両マスタの値（空欄なら車種表の最大換算）で、自動配車の積載上限と同じです。幹線・路線は上限なしとして扱います。車両名を押すと、下にその車両・幹線便の配送店舗と積込明細が出ます。幹線便は、幹線一括・業者割当・遠方で振り分けた届先の合計です。</p></section>`;
}
function vehSummarySheet() { const { list, ows } = vehSummary();
  return { name: "車両別集計", cols: [14, 16, 6, 8].concat(ows.map(() => 9), [8, 8, 7, 8, 6, 9, 10]), rows: [["車両／幹線", "車種・運送会社", "届先", "ケース"].concat(ows.map(o => o + "ケース"), ["最大換算", "積載換算", "積載率", "残り換算", "判定", "重量kg", "配送料"])]
    .concat(list.map(r => { const cap = r.own ? vehCap(r.v) : 0; return [r.who || "未配車", r.v ? r.v.type + "・" + r.v.company : r.who ? "幹線・路線" : "", r.dests.size, r.qty].concat(ows.map(o => r.by[o] || 0), [cap ? Math.round(KZ(cap) * 10) / 10 : "", Math.round(KZ(r.sai) * 10) / 10, cap ? Math.round(r.sai / cap * 1000) / 10 + "%" : "", cap ? Math.round(KZ(cap - r.sai) * 10) / 10 : "", !r.who ? "" : !r.sai ? "空車" : !cap ? "OK" : r.sai > cap + 1e-6 ? "超過" : "OK", Math.round(r.kg), Math.round(r.fee)]); })) }; }
function loadSheet(who) { const rows = [["配送順", "届先名", "地域", "市区町村", "荷主", "商品CD", "商品名", "数量", "単位", "換算", "重量kg", "チェック"]];
  loadList(who).forEach(g => g.lines.forEach(l => rows.push([g.n, g.dest, l.area, l.city, l.owner, l.total ? "" : l.item, l.itemName, l.qty, l.unit, Math.round(KZ(l.sai) * 100) / 100, Math.round(l.weight * 10) / 10, ""])));
  return { name: who || "未配車", rows, cols: [6, 34, 6, 14, 8, 12, 34, 7, 6, 7, 8, 8] }; }

/* ---------- 出荷実績 ---------- */
let actView = "day";
function vehMonth() {
  const ows = S.cfg.owners.map(o => o.name); const m = new Map(); const days = new Set();
  actualRows().forEach(r => { const w = r.who || ""; days.add(r.date);
    if (!m.has(w)) { const v = vehByDriver(w); m.set(w, { who: w, v, own: !!(v && isOwnVeh(v)), days: new Set(), stops: new Set(), qty: 0, sai: 0, kg: 0, fee: 0, feeBy: {}, byDay: {} }); }
    const x = m.get(w); x.days.add(r.date); x.stops.add(r.date + "|" + r.dest); x.qty += +r.qty || 0; x.sai += +r.sai || 0; x.kg += +r.weight || 0; x.fee += +r.fee || 0;
    x.feeBy[r.owner] = (x.feeBy[r.owner] || 0) + (+r.fee || 0); x.byDay[r.date] = (x.byDay[r.date] || 0) + (+r.fee || 0); });
  const list = [...m.values()].sort((a, b) => (b.own - a.own) || (!a.who) - (!b.who) || b.fee - a.fee);
  return { list, ows, days: [...days].sort() };
}
function vActualVeh() {
  const { list, ows, days } = vehMonth(); const total = list.reduce((a, x) => a + x.fee, 0); const maxFee = Math.max(1, ...list.map(x => x.fee));
  if (!list.length) return `<section class="panel"><p class="hint">${S.month.replace("-", "年")}月に出荷確定した日がまだありません。</p></section>`;
  const tbl = `<div class="tw"><table class="tbl"><thead><tr><th>車両／幹線</th><th>車種・運送会社</th><th class="r">稼働日</th><th class="r">延べ届先</th><th class="r">ケース</th><th class="r">最大才数</th><th class="r">才数</th><th class="r">平均積載率</th><th class="r">重量kg</th>${ows.map(o => `<th class="r">${esc(o)}<br>配送料</th>`).join("")}<th class="r">売上（配送料）</th><th class="r">1日平均</th><th style="min-width:9rem">構成比</th></tr></thead><tbody>
    ${list.map(x => `<tr${!x.who ? ' class="un"' : ""}><td><b>${x.who ? esc(x.who) : "未配車のまま確定"}</b></td><td class="meta">${x.v ? `${esc(x.v.type)}・${esc(x.v.company)}` : x.who ? "幹線・路線" : ""}</td>
      <td class="r mono">${x.days.size}</td><td class="r mono">${N(x.stops.size)}</td><td class="r mono">${N(x.qty)}</td><td class="r mono">${x.own ? N(vehCap(x.v), 1) : ""}</td><td class="r mono">${N(x.sai, 0)}</td><td class="r mono">${x.own && x.days.size ? N(x.sai / (vehCap(x.v) * x.days.size) * 100, 1) + "%" : ""}</td><td class="r mono">${N(x.kg)}</td>
      ${ows.map(o => `<td class="r mono">${x.feeBy[o] ? N(x.feeBy[o]) : ""}</td>`).join("")}<td class="r mono b">${N(x.fee)}</td><td class="r mono">${x.days.size ? N(x.fee / x.days.size) : ""}</td>
      <td><div class="minibar"><i style="width:${(x.fee / maxFee * 100).toFixed(1)}%"></i></div><span class="meta mono">${total ? N(x.fee / total * 100, 1) : 0}%</span></td></tr>`).join("")}
    </tbody><tfoot><tr><td>合計</td><td></td><td class="r mono">${days.length}</td><td class="r mono">${N(list.reduce((a, x) => a + x.stops.size, 0))}</td><td class="r mono">${N(list.reduce((a, x) => a + x.qty, 0))}</td><td></td><td class="r mono">${N(list.reduce((a, x) => a + x.sai, 0), 0)}</td><td></td><td class="r mono">${N(list.reduce((a, x) => a + x.kg, 0))}</td>${ows.map(o => `<td class="r mono">${N(list.reduce((a, x) => a + (x.feeBy[o] || 0), 0))}</td>`).join("")}<td class="r mono b">${N(total)}</td><td></td><td></td></tr></tfoot></table></div>`;
  const dayTbl = `<div class="tw"><table class="tbl"><thead><tr><th>日付</th>${list.map(x => `<th class="r">${x.who ? esc(x.who) : "未配車"}</th>`).join("")}<th class="r">合計</th></tr></thead><tbody>
    ${days.map(d => `<tr><td class="mono">${+d.slice(8)}日</td>${list.map(x => `<td class="r mono">${x.byDay[d] ? N(x.byDay[d]) : ""}</td>`).join("")}<td class="r mono b">${N(list.reduce((a, x) => a + (x.byDay[d] || 0), 0))}</td></tr>`).join("")}</tbody></table></div>`;
  return `<div class="tiles">${list.filter(x => x.own).slice(0, 4).map(x => tile(x.who, `${yen(x.fee)}<small>${x.days.size}日</small>`)).join("")}</div>
    <section class="panel"><h2>車両別の売上（${S.month.replace("-", "年")}月・出荷確定分）</h2>${tbl}
    <p class="hint">売上は、その車両・幹線便で運んだ届先の配送料（各荷主の単価・ランク・タリフで計算した額）の合計です。業者割当で「配送料計上×」の幹線便は0円です。三幸の幹線料（1台あたりの定額）や保管料・荷役料は車両別には入っていません（請求画面に出ます）。</p></section>
    <section class="panel"><h2>日別×車両の売上</h2>${dayTbl}</section>`;
}
function vActual() {
  if (!S.act || S.act.month !== S.month) return loading();
  const sw = `<div class="chips"><button class="chip" aria-pressed="${actView === "day"}" data-actview="day">日別・荷主別</button><button class="chip" aria-pressed="${actView === "veh"}" data-actview="veh">車両別の売上</button></div>`;
  if (actView === "veh") return `<section class="intro row-between"><div><h1>${S.month.replace("-", "年")}月の出荷実績</h1><p>出荷確定した日の、車両・幹線便ごとの合計です。</p></div><div class="btns"><button data-act="xlsVehMonth">車両別をExcelで保存</button></div></section>${sw}${vActualVeh()}`;
  return sw + vActualDay();
}
function vActualDay() {
  const daily = dailyByOwner(); const nd = monthDays(S.month); const ows = S.cfg.owners.map(o => o.name);
  const tot = {}; ows.concat(["合計"]).forEach(o => tot[o] = { qty: 0, sai: 0, weight: 0, fee: 0 });
  let days = 0; const rows = [];
  for (let d = 1; d <= nd; d++) { const date = S.month + "-" + String(d).padStart(2, "0"); let any = false; const all = { qty: 0, sai: 0, weight: 0, fee: 0 };
    const cells = ows.map(o => { const x = daily[date + "|" + o]; if (!x) return `<td class="r mono dim">—</td><td class="r mono dim"></td><td class="r mono dim"></td>`; any = true;
      ["qty", "sai", "weight", "fee"].forEach(k => { tot[o][k] += x[k]; all[k] += x[k]; tot["合計"][k] += x[k]; });
      return `<td class="r mono">${N(x.qty)}</td><td class="r mono">${N(x.sai, 0)}</td><td class="r mono">${N(x.fee)}</td>`; }).join("");
    if (any) days++;
    rows.push(`<tr${any ? "" : ' class="dimrow"'}><td class="mono">${d}日</td>${cells}<td class="r mono b">${any ? N(all.qty) : ""}</td><td class="r mono b">${any ? N(all.sai, 0) : ""}</td><td class="r mono b">${any ? N(all.fee) : ""}</td></tr>`); }
  return `<section class="intro row-between"><div><h1>${S.month.replace("-", "年")}月の出荷実績</h1><p>出荷確定した日の合計です（ケース・才数・配送料）。稼働 ${days}日。</p></div><div class="btns"><button data-act="xlsActual">明細をExcelで保存</button></div></section>
    <div class="tiles">${ows.map(o => tile(o, `${N(tot[o].qty)}<small>ケース ${yen(tot[o].fee)}</small>`)).join("")}</div>
    <section class="panel"><div class="tw"><table class="tbl"><thead><tr><th rowspan="2">日付</th>${ows.map(o => `<th colspan="3" class="c">${esc(o)}</th>`).join("")}<th colspan="3" class="c">合計</th></tr><tr>${ows.concat(["合計"]).map(() => `<th class="r">ケース</th><th class="r">才数</th><th class="r">配送料</th>`).join("")}</tr></thead>
    <tbody>${rows.join("")}</tbody><tfoot><tr><td>月計</td>${ows.concat(["合計"]).map(o => `<td class="r mono">${N(tot[o].qty)}</td><td class="r mono">${N(tot[o].sai, 0)}</td><td class="r mono">${N(tot[o].fee)}</td>`).join("")}</tr>
    <tr><td>1日平均</td>${ows.concat(["合計"]).map(o => `<td class="r mono">${days ? N(tot[o].qty / days) : ""}</td><td class="r mono">${days ? N(tot[o].sai / days, 0) : ""}</td><td class="r mono">${days ? N(tot[o].fee / days) : ""}</td>`).join("")}</tr></tfoot></table></div></section>`;
}
const loading = () => `<section class="panel empty"><p>読み込み中…</p></section>`;

/* ---------- 在庫 ---------- */
let invOwner = "";
function vInv() {
  if (!S.inv || S.inv.month !== S.month || !S.act) return loading();
  if (!invOwner || !S.cfg.owners.some(o => o.name === invOwner)) invOwner = (S.cfg.owners[0] || {}).name || "";
  const o = S.cfg.owners.find(x => x.name === invOwner); if (!o) return emptyMasters();
  const c = invCalc(o.name); const wd = d => "日月火水木金土"[new Date(S.month + "-" + String(d).padStart(2, "0") + "T00:00:00").getDay()];
  return `<section class="intro row-between"><div><h1>${S.month.replace("-", "年")}月の在庫</h1><p>入庫ケース数とPL枚数を入力します。出庫は出荷実績（確定分）から自動で入り、違うときは上書きできます。</p></div>
      <div class="btns"><label class="btn file">入庫データを読み込む<input type="file" accept=".xlsx,.xls,.csv,.txt" data-infile hidden></label><button data-act="carry">前月末から繰越</button></div></section>
    <div class="chips">${S.cfg.owners.map(x => `<button class="chip" aria-pressed="${x.name === invOwner}" data-invowner="${esc(x.name)}" style="--oc:${ownerColor(x.name)}">${esc(x.name)}</button>`).join("")}</div>
    <div class="tiles">${tile("入庫 月計", `${N(c.sumIn)}<small>ケース</small>`)}${tile("出庫 月計", `${N(c.sumOut)}<small>ケース</small>`)}${tile("月末在庫", `${N(c.endStock)}<small>ケース</small>`)}${tile("PL（最後の入力）", `${N(c.lastPl)}<small>枚</small>`)}</div>
    <section class="panel"><div class="tw"><table class="tbl inv"><thead><tr><th>日付</th><th class="r">入庫ｹｰｽ</th><th class="r">出庫ｹｰｽ</th><th class="r">在庫ｹｰｽ</th><th class="r">PL在庫(枚)</th></tr></thead><tbody>
      <tr class="prev"><td>前月末</td><td></td><td></td><td><input class="num" id="inv-prev-cs" data-inv="prev:cs" value="${esc(c.prev.cs ?? "")}" inputmode="decimal" aria-label="前月末在庫"></td><td><input class="num" id="inv-prev-pl" data-inv="prev:pl" value="${esc(c.prev.pl ?? "")}" inputmode="decimal" aria-label="前月末PL"></td></tr>
      ${c.rows.map(r => `<tr><td class="mono">${r.d}日<small>${wd(r.d)}</small></td><td><input class="num" id="inv-in-${r.d}" data-inv="in:${r.d}" value="${esc(r.in)}" inputmode="decimal" aria-label="${r.d}日の入庫"></td>
        <td><input class="num${r.outOver ? " over" : ""}" id="inv-out-${r.d}" data-inv="out:${r.d}" value="${r.outOver ? esc(r.out) : ""}" placeholder="${r.autoOut ? N(r.autoOut) : ""}" inputmode="decimal" aria-label="${r.d}日の出庫"></td>
        <td class="r mono">${N(r.stock)}</td><td><input class="num" id="inv-pl-${r.d}" data-inv="pl:${r.d}" value="${esc(r.pl)}" inputmode="decimal" aria-label="${r.d}日のPL"></td></tr>`).join("")}
    </tbody></table></div><p class="hint">出庫欄が空のときは出荷実績の値（薄い数字）を使います。保管料の数量：三幸＝3期の（期首在庫＋期中入庫）の合計、サンヨー＝最後に入れたPL枚数、エース＝月末在庫、大塚＝固定。</p></section>`;
}

/* ---------- 請求 ---------- */
let billOwner = "";
function vBill() {
  if (!S.inv || S.inv.month !== S.month || !S.bill || !S.act) return loading();
  const B = billCalc(); const g = S.cfg.general;
  if (!billOwner || !B.some(b => b.o.name === billOwner)) billOwner = (B[0] || { o: {} }).o.name || "";
  const b = B.find(x => x.o.name === billOwner);
  const sum = k => B.reduce((a, x) => a + (x[k] || 0), 0);
  const [y, m] = S.month.split("-");
  const tbl = `<div class="tw"><table class="tbl"><thead><tr><th>荷主</th><th>保管</th><th class="r">保管数量</th><th class="r">保管料</th><th class="r">入庫料</th><th class="r">出庫料</th><th class="r">出荷才数</th><th class="r">配送料</th><th class="r">固定費</th><th class="r">幹線台数</th><th class="r">幹線料</th><th class="r">その他</th><th class="r">小計</th><th class="r">消費税</th><th class="r">請求合計</th></tr></thead><tbody>
    ${B.map(x => `<tr><td><span class="otag" style="--oc:${ownerColor(x.o.name)}">${esc(x.o.name)}</span></td><td>${esc(x.mode)}</td><td class="r mono">${N(x.qty)}<small> ${esc(x.unit)}</small></td><td class="r mono">${N(x.storeFee)}</td><td class="r mono">${N(x.inFee)}</td><td class="r mono">${N(x.outFee)}</td><td class="r mono">${N(x.sai, 0)}</td><td class="r mono">${N(x.deliv)}</td><td class="r mono">${N(x.fixed)}</td>
      <td><input class="num sm" id="bill-trunk-${esc(x.o.name)}" data-bill="${esc(x.o.name)}:trunkN" value="${esc(x.trunkN ?? "")}" inputmode="numeric" aria-label="${esc(x.o.name)}の幹線台数" ${x.o.trunkPrice ? "" : "disabled"}></td><td class="r mono">${N(x.trunk)}</td>
      <td><input class="num" id="bill-other-${esc(x.o.name)}" data-bill="${esc(x.o.name)}:other" value="${esc(x.other || "")}" inputmode="numeric" aria-label="${esc(x.o.name)}のその他"></td><td class="r mono">${N(x.sub)}</td><td class="r mono">${N(x.tax)}</td><td class="r mono b">${N(x.total)}</td></tr>`).join("")}
    </tbody><tfoot><tr><td>合計</td><td></td><td></td><td class="r mono">${N(sum("storeFee"))}</td><td class="r mono">${N(sum("inFee"))}</td><td class="r mono">${N(sum("outFee"))}</td><td></td><td class="r mono">${N(sum("deliv"))}</td><td class="r mono">${N(sum("fixed"))}</td><td></td><td class="r mono">${N(sum("trunk"))}</td><td class="r mono">${N(sum("other"))}</td><td class="r mono">${N(sum("sub"))}</td><td class="r mono">${N(sum("tax"))}</td><td class="r mono b">${N(sum("total"))}</td></tr></tfoot></table></div>`;
  const inv = b ? `<article class="invoice"><div class="inv-top"><h2>請　求　書</h2><div class="meta r">請求日 ${y}年${+m}月${monthDays(S.month)}日</div></div>
      <div class="inv-to"><div class="to">${esc(b.o.billTo || b.o.name)}　御中</div><div class="from">${esc(g.issuer)}<br><small>${esc(g.issuerAddr)}</small></div></div>
      <p>下記の通りご請求申し上げます。</p><div class="inv-total"><span>ご請求金額（税込）</span><b>${yen(b.total)}</b><span class="meta">対象期間 ${y}/${m}/01〜${m}/${monthDays(S.month)}</span></div>
      <table class="tbl inv-tbl"><thead><tr><th>内訳</th><th class="r">数量</th><th>単位</th><th class="r">単価</th><th class="r">金額</th><th>備考</th></tr></thead><tbody>
      ${invLines(b).map(r => `<tr><td>${esc(r[0])}</td><td class="r mono">${r[1] === "" ? "" : N(r[1], Number.isInteger(+r[1]) ? 0 : 1)}</td><td>${esc(r[2])}</td><td class="r mono">${r[3] === "" ? "" : N(r[3], Number.isInteger(+r[3]) ? 0 : 1)}</td><td class="r mono">${N(r[4])}</td><td>${esc(r[5])}</td></tr>`).join("")}
      </tbody><tfoot><tr><td colspan="4" class="r">小計</td><td class="r mono">${N(b.sub)}</td><td></td></tr><tr><td colspan="4" class="r">消費税（${Math.round(Engine.num(g.tax) * 100)}%）</td><td class="r mono">${N(b.tax)}</td><td></td></tr><tr><td colspan="4" class="r b">合計</td><td class="r mono b">${N(b.total)}</td><td></td></tr></tfoot></table></article>` : "";
  return `<section class="intro row-between"><div><h1>${y}年${+m}月の請求</h1><p>保管・入出庫は在庫画面、配送料は出荷実績（確定分）から計算します。幹線台数とその他は入力します。</p></div><div class="btns"><button data-act="xlsBill">請求明細と請求書をExcelで保存</button></div></section>
    <section class="panel"><h2>請求明細</h2>${tbl}</section>
    <div class="chips">${B.map(x => `<button class="chip" aria-pressed="${x.o.name === billOwner}" data-billowner="${esc(x.o.name)}" style="--oc:${ownerColor(x.o.name)}">${esc(x.o.name)}の請求書</button>`).join("")}</div>${inv}`;
}
function invLines(b) { const o = b.o; return [["保管料", b.qty, b.unit, Engine.num(o.storePrice), b.storeFee, "保管方式：" + b.mode], ["入庫料", b.inQty, "ｹｰｽ", Engine.num(o.inFee), b.inFee, ""], ["出庫料", b.outQty, "ｹｰｽ", Engine.num(o.outFee), b.outFee, ""],
  ["配送料", Math.round(b.sai), "才", "", b.deliv, o.deliv + "（明細は出荷実績）"], [o.fixedName || "固定費", b.fixed ? 1 : "", "月", "", b.fixed, ""], ["幹線料", b.trunkN === "" ? "" : Engine.num(b.trunkN), "台", Engine.num(o.trunkPrice), b.trunk, ""], ["その他", "", "", "", b.other, b.otherNote || "返品引取など"]]; }

