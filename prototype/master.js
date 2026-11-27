/* ===== マスタ・設定 ===== */
const MTABS = [["stores", "店舗マスタ"], ["pins", "納品先マップ"], ["products", "商品マスタ"], ["districts", "地区コード距離"], ["nayose", "名寄せ（住所）"], ["vehicles", "車両マスタ"], ["vendors", "業者割当"], ["trunks", "幹線一括"], ["owners", "荷主設定"], ["prices", "単価・車種"], ["dispatch", "配車条件・位置"], ["excel", "Excelから読み込む"]];
const GRIDS = {
  stores: { rows: () => S.stores, arr: true, size: 600, cols: [[0, "荷主", 5], [1, "店舗CD", 7], [2, "店舗名（データ）", 16], [3, "統一届先名", 16], [4, "地域", 4], [5, "距離km", 5, "num"], [6, "方面", 5], [8, "市区町村", 9], [9, "緯度", 6, "num"], [10, "経度", 6, "num"], [11, "納品開始", 5], [12, "納品終了", 5], [13, "固定ドライバー", 7], [7, "備考", 12]],
    blank: () => ["", "", "", "", "", "", "", "", "", "", "", "", "", ""], note: "統一届先名をそろえると、4社分を同じ届先として配車します。緯度・経度が空欄なら市区町村の位置で計算。固定ドライバー＝毎回このドライバー（幹線名も可）。" },
  products: { rows: () => S.products, arr: true, size: 500, cols: [[0, "荷主", 5], [1, "商品CD", 8], [2, "商品名", 20], [3, "単位", 4], [4, "ｹｰｽ/単位", 4, "num"], [5, "縦mm", 4, "num"], [6, "横mm", 4, "num"], [7, "高mm", 4, "num"], [8, "才数(直接)", 5, "num"], [9, "換算/単位", 5, "num"], [10, "重量kg/単位", 5, "num"], [11, "PL入数", 4, "num"], ["calc", "採用才数", 5], [12, "備考", 14]],
    blank: () => ["", "", "", "ケース", 1, "", "", "", "", "", "", "", ""], note: "才数は ①才数(直接) ②寸法 ③換算×換算1才 ④重量×推定才/kg（大塚）⑤荷主のみなし才数 の順で決まります。" },
  vehicles: { cfg: "vehicles", cols: [["car", "車番", 6], ["type", "車種", 5], ["company", "運送会社", 8], ["driver", "ドライバー／幹線名", 9], ["maxKz", "最大換算(上書き)", 6, "num"], ["maxKg", "最大重量kg(上書き)", 6, "num"], ["use", "自動配車に使う", 5, "bool"], ["free", "車格・積載の制限なし", 5, "bool"], ["note", "備考", 10]],
    blank: () => ({ car: "", type: "4t", company: "", driver: "", maxSai: "", note: "", trunkNo: "", use: true }), note: "車種が「幹線」「路線」の行は幹線便。それ以外の車両を自動配車に使います。最大才数が空欄なら車種表（換算×換算1才）から。" },
  vendors: { cfg: "vendors", cols: [["owner", "荷主", 5], ["code", "業者コード", 7], ["name", "業者名", 10], ["assign", "割当先（空欄＝自社配車）", 10], ["charge", "配送料計上（○/×）", 6]],
    blank: () => ({ owner: "", code: "", name: "", assign: "", charge: "○" }), note: "割当先を入れた業者の分は配車表に載らず、その幹線便に直接入ります。" },
  trunks: { cfg: "trunkRules", cols: [["owner", "荷主（空欄＝全荷主）", 6], ["area", "地域（県）", 6], ["city", "市区町村（空欄＝県全体）", 10], ["name", "届先名に含む語（空白区切り）", 12], ["trunk", "幹線（ドライバー欄の名前／自社便＝回さない）", 12]],
    blank: () => ({ owner: "", area: "", city: "", name: "", trunk: "" }), note: "優先順：届先名の指定 ＞ 市区町村の指定 ＞ 県だけの指定。市区町村は先頭一致（「名古屋市」で全区）。届先名は書いた語がすべて含まれる届先に当てます（例「加藤産業 四日市」）。幹線に「自社便」と書くと、その条件の届先は幹線に回しません（県全体の指定の例外に使います）。荷主を入れた行は、その荷主の荷物がある届先だけに効きます。" }
};
function startEdit(tab) {
  S.mtab = tab; S.mq = ""; S.dirty = false;
  const gd = GRIDS[tab];
  if (tab === "pins") { S.mEdit = clone(S.cfg.pinLinks || {}); return; }
  if (tab === "nayose") { S.mEdit = clone(S.cfg.nayose || {}); return; }
  if (tab === "districts") { S.mEdit = {}; (S.cfg.districts || []).forEach(x => S.mEdit[String(x[0]).slice(0, 5)] = [x[3] ?? "", x[4] ?? "", x[1] ?? "", x[2] ?? ""]); return; }
  if (gd) S.mEdit = clone(gd.arr ? gd.rows() : S.cfg[gd.cfg] || []);
  else if (tab === "owners") S.mEdit = clone(S.cfg.owners);
  else if (tab === "prices") S.mEdit = clone({ vtypes: S.cfg.vtypes, areaPrice: S.cfg.areaPrice, ranks: S.cfg.ranks, rankRegions: S.cfg.rankRegions, general: S.cfg.general });
  else if (tab === "dispatch") S.mEdit = clone({ dispatch: S.cfg.dispatch, places: S.cfg.places, prefs: S.cfg.prefs });
  else S.mEdit = null;
}
function vMaster() {
  if (!S.mEdit && S.mtab !== "excel") startEdit(S.mtab);
  const sub = `<nav class="subtabs">${MTABS.map(([k, l]) => `<button data-mtab="${k}" aria-current="${k === S.mtab ? "page" : "false"}">${l}</button>`).join("")}</nav>`;
  const saveBar = S.mtab === "excel" ? "" : `<div class="savebar${S.dirty ? " on" : ""}"><span>${S.dirty ? "保存していない変更があります" : "変更はありません"}</span><button data-act="mReset" ${S.dirty ? "" : "disabled"}>元に戻す</button><button class="primary" data-act="mSave" ${S.dirty ? "" : "disabled"}>保存</button></div>`;
  let body = "";
  if (S.mtab === "pins") body = pinsView();
  else if (S.mtab === "districts") body = districtsView();
  else if (S.mtab === "nayose") body = nayoseView();
  else if (GRIDS[S.mtab]) body = gridView(S.mtab);
  else if (S.mtab === "owners") body = ownersView();
  else if (S.mtab === "prices") body = pricesView();
  else if (S.mtab === "dispatch") body = dispatchCfgView();
  else body = excelView();
  return `<section class="intro"><h1>マスタ・設定</h1><p>ここでの変更は、事務所のほかの人の画面にも反映されます。</p></section>${sub}${body}${saveBar}`;
}
function cellVal(r, c) { return c === "calc" ? null : (Array.isArray(r) ? r[c] : r[c]); }
function gridView(tab) {
  const gd = GRIDS[tab]; const rows = S.mEdit; const q = S.mq.trim().toLowerCase();
  let idx = rows.map((r, i) => i);
  if (q) idx = idx.filter(i => JSON.stringify(rows[i]).toLowerCase().includes(q));
  const shown = idx.slice(0, 200);
  const addUn = tab === "stores" ? unregStores() : tab === "products" ? unregProducts() : [];
  const head = gd.cols.map(c => `<th style="min-width:${c[2] * 0.62}rem">${esc(c[1])}</th>`).join("");
  const body = shown.map(i => { const r = rows[i];
    return `<tr>${gd.cols.map(([k, , , ty], ci) => {
      if (k === "calc") { const o = S.ix.owners[r[0]] || {}; const ps = Engine.productSai(r, o, S.cfg.general); return `<td class="r mono calc">${ps.sai ? N(ps.sai, 3) : ""}<small>${esc(ps.state)}</small></td>`; }
      const v = cellVal(r, k);
      if (ty === "bool") return `<td class="c"><input type="checkbox" id="m-${i}-${ci}" data-cell="${i}:${ci}" ${v !== false ? "checked" : ""} aria-label="${esc(gd.cols[ci][1])}"></td>`;
      return `<td><input id="m-${i}-${ci}" data-cell="${i}:${ci}" value="${esc(v ?? "")}" class="${ty === "num" ? "num" : ""}" aria-label="${esc(gd.cols[ci][1])}"></td>`; }).join("")}
      <td><button class="x" data-act="mDel" data-row="${i}" aria-label="この行を削除">×</button></td></tr>`; }).join("");
  return `<section class="panel"><div class="row-between"><div class="search"><input type="search" id="mq" placeholder="検索（名前・コード・地域など）" value="${esc(S.mq)}" aria-label="検索"><span class="meta">${N(idx.length)} / ${N(rows.length)}件${idx.length > 200 ? "（先頭200件を表示）" : ""}</span></div>
    <div class="btns"><button data-act="mAdd">＋ 行を追加</button>${addUn.length ? `<button class="strong" data-act="mAddUn">今日の取込で未登録の${tab === "stores" ? "店舗" : tab === "products" ? "商品" : "地区コード"}を追加（${addUn.length}件）</button>` : ""}</div></div>
    <p class="hint">${esc(gd.note)}</p><div class="tw grid"><table class="tbl edit"><thead><tr>${head}<th></th></tr></thead><tbody>${body}</tbody></table></div></section>`;
}
function unregStores() { const have = new Set(S.mEdit.map(r => r[0] + "_" + Engine.normCode(r[1], Engine.num((S.ix.owners[r[0]] || {}).storePad)))); const out = new Map();
  S.lines.forEach(l => { const k = l.owner + "_" + l.store; if (!have.has(k) && !out.has(k)) { const ad = Engine.parseAddr(l.addr || ""); out.set(k, [l.owner, l.store, l.storeName, l.storeName, ad.area, "", "", l.addr ? "取込の住所：" + Engine.t(l.addr) : "取込から追加", ad.city, "", "", "", "", ""]); } }); return [...out.values()]; }
function unregProducts() { const have = new Set(S.mEdit.map(r => r[0] + "_" + Engine.normCode(r[1], Engine.num((S.ix.owners[r[0]] || {}).itemPad)))); const out = new Map();
  S.lines.forEach(l => { if (l.total) return; const k = l.owner + "_" + l.item; if (!have.has(k) && !out.has(k)) out.set(k, [l.owner, l.item, l.itemName === "★マスタ未登録" ? "" : l.itemName, "ケース", 1, "", "", "", "", "", "", "", "取込から追加"]); }); return [...out.values()]; }

const OWNER_FIELDS = [["name", "荷主名"], ["billTo", "請求先名"], ["unit", "数量単位"], ["fileKey", "取込ファイル名に含む文字（, 区切り）"], ["storeMode", "保管方式（3期制/月末ケース/月末PL/固定）"], ["storePrice", "保管単価", 1], ["fixedQty", "固定数量（固定のとき）", 1], ["inFee", "入庫料 円/ケース", 1], ["outFee", "出庫料 円/ケース", 1],
  ["deliv", "配送方式（換算/ランク/地域ケース/重量タリフ/才数/ケース）"], ["delivPrice", "配送単価", 1], ["trunkPrice", "幹線 円/台", 1], ["fixedName", "月額固定費の名称"], ["fixedFee", "月額固定費", 1],
  ["col.store", "列：店舗CD", 1], ["col.storeName", "列：店舗名", 1], ["col.storeName2", "列：店舗名2", 1], ["col.item", "列：商品CD（空欄＝店舗合計）", 1], ["col.itemName", "列：商品名", 1], ["col.qty", "列：数量", 1], ["col.start", "開始行", 1],
  ["col.filter", "列：絞込", 1], ["col.filterVal", "絞込値（, 区切りで複数可）"], ["col.filter2", "列：絞込2", 1], ["col.filterVal2", "絞込値2（, 区切りで複数可）"], ["col.kanzan", "列：換算", 1], ["col.weight", "列：重量", 1], ["col.vendor", "列：業者CD", 1], ["trunkByVendor", "幹線は業者コードだけで判別（○）"], ["col.district", "列：地区コード（距離の参照）", 1], ["col.date", "列：配送日（納品日・着日。入れるとその日に取り込む）", 1], ["col.lot", "列：ロット（入れると、そのロットから引き当てる）", 1], ["col.lbbd", "列：賞味期限（ロットの期限日）", 1], ["tariffSplitKg", "タリフの区切り重量kg（例 12000）", 1], ["tariffMult", "タリフ金額に掛ける倍率（例 1.1）", 1], ["col.pref", "列：県名（住所の補助）", 1], ["col.addr", "列：住所", 1], ["col.addr2", "列：住所2", 1], ["col.dims", "列：縦（横・高が続く）", 1],
  ["storePad", "店舗CD桁数", 1], ["itemPad", "商品CD桁数", 1], ["estSaiPerKg", "推定才/kg", 1], ["saiMm3", "1才(mm³) 荷主別", 1], ["deemSai", "みなし才/ケース", 1], ["deemKg", "みなしkg/才", 1]];
const getP = (o, p) => p.split(".").reduce((a, k) => a == null ? undefined : a[k], o);
function setP(o, p, v) { const ks = p.split("."); let x = o; ks.slice(0, -1).forEach(k => x = x[k] = x[k] || {}); x[ks[ks.length - 1]] = v; }
function ownersView() {
  return `<section class="panel"><p class="hint">取込データの列番号（A列＝1）と料金の決め方です。取込ファイル名に含む文字を入れておくと、まとめてドロップしたときに荷主を自動で判断します。</p><div class="tw"><table class="tbl edit kvt"><thead><tr><th>項目</th>${S.mEdit.map(o => `<th style="--oc:${ownerColor(o.name)}">${esc(o.name)}</th>`).join("")}</tr></thead><tbody>
    ${OWNER_FIELDS.map(([k, l, n]) => `<tr><th scope="row">${esc(l)}</th>${S.mEdit.map((o, i) => `<td><input id="ow-${i}-${k}" data-owner-f="${i}:${k}" value="${esc(getP(o, k) ?? "")}" class="${n ? "num" : ""}" aria-label="${esc(o.name)} ${esc(l)}"></td>`).join("")}</tr>`).join("")}
  </tbody></table></div></section>`;
}
function pricesView() {
  const e = S.mEdit, g = e.general;
  const inp = (path, v, num, lab) => `<input id="p-${path.replace(/[^\w-]/g, "_")}" data-p="${path}" value="${esc(v ?? "")}" class="${num ? "num" : ""}" aria-label="${esc(lab || path)}">`;
  return `<div class="cols2"><section class="panel"><h2>全般</h2><div class="form">
      <label>1才（mm³）${inp("general.saiMm3", g.saiMm3, 1)}</label><label>サンヨー換算1＝才${inp("general.kanzanSai", g.kanzanSai, 1)}</label><label>消費税率（0.1＝10%）${inp("general.tax", g.tax, 1)}</label>
      <label>請求元${inp("general.issuer", g.issuer)}</label><label>請求元 住所・TEL${inp("general.issuerAddr", g.issuerAddr)}</label></div></section>
    <section class="panel"><h2>車種表</h2><table class="tbl edit"><thead><tr><th>車種</th><th>最大換算</th><th>最大才数(直接)</th><th class="r">最大才数</th><th>最大重量kg</th></tr></thead><tbody>${e.vtypes.map((t, i) => `<tr><td>${inp(`vtypes.${i}.type`, t.type)}</td><td>${inp(`vtypes.${i}.kanzan`, t.kanzan, 1)}</td><td>${inp(`vtypes.${i}.maxSai`, t.maxSai, 1)}</td><td class="r mono">${N(Engine.num(t.maxSai) > 0 ? t.maxSai : Engine.num(t.kanzan) * Engine.num(g.kanzanSai), 1)}</td><td>${inp(`vtypes.${i}.maxKg`, t.maxKg ?? "", 1)}</td></tr>`).join("")}</tbody></table><div class="btns"><button data-act="pAdd" data-k="vtypes">＋ 車種を追加</button></div></section>
    <section class="panel"><h2>地域別ケース単価（地域ケース方式）</h2><table class="tbl edit"><thead><tr><th>地域</th><th>円/ケース</th></tr></thead><tbody>${e.areaPrice.map((a, i) => `<tr><td>${inp(`areaPrice.${i}.area`, a.area)}</td><td>${inp(`areaPrice.${i}.price`, a.price, 1)}</td></tr>`).join("")}</tbody></table><div class="btns"><button data-act="pAdd" data-k="areaPrice">＋ 地域を追加</button></div></section>
    <section class="panel"><h2>ランク単価表（ランク方式）</h2><p class="hint">才数(以上)の小さい順に判定。地域名は店舗マスタの地域と同じ文字に。地域列名は「,」区切りで変更できます。</p>
      <label class="inline">地域の列 <input id="p-regions" data-regions value="${esc((e.rankRegions || []).join(","))}" aria-label="ランク単価の地域"></label>
      <table class="tbl edit"><thead><tr><th>ランク</th><th>才数(以上)</th>${(e.rankRegions || []).map(r => `<th>${esc(r)}</th>`).join("")}</tr></thead><tbody>${e.ranks.map((r, i) => `<tr><td>${inp(`ranks.${i}.rank`, r.rank)}</td><td>${inp(`ranks.${i}.min`, r.min, 1)}</td>${(e.rankRegions || []).map(g2 => `<td>${inp(`ranks.${i}.prices.${g2}`, (r.prices || {})[g2], 1)}</td>`).join("")}</tr>`).join("")}</tbody></table><div class="btns"><button data-act="pAdd" data-k="ranks">＋ ランクを追加</button></div></section>
    <section class="panel"><h2>タリフ表（重量タリフ方式）</h2>${tariffInfo()}
      <div class="form" style="margin-top:10px"><label>重量kg<input id="tc-w" class="num" value="${esc(S.tcW ?? 624)}" inputmode="decimal"></label><label>距離km<input id="tc-k" class="num" value="${esc(S.tcK ?? 21.2)}" inputmode="decimal"></label></div>
      <p class="mono" id="tc-out">${tariffTry()}</p>
      <label class="btn file" style="margin-top:6px">タリフ表のExcelを読み込む<input type="file" accept=".xlsx,.xlsm,.xls" data-tariffxls hidden></label>
      <p class="hint">「○○％下限マスタ」のシートがあるExcelを選ぶと、使う表を選べます。区切り重量と倍率は「荷主設定」の大塚の列で変えられます。</section></div>`;
}
function dispatchCfgView() {
  const d = S.mEdit.dispatch; if (d.rangeKm === undefined) d.rangeKm = 100; if (d.farTrunk === undefined) d.farTrunk = "路線便"; const inp = (k, lab, num) => `<label>${lab}<input id="dc-${k}" data-dc="${k}" value="${esc(d[k] ?? "")}" class="${num ? "num" : ""}"></label>`;
  return `<div class="cols2"><section class="panel"><h2>配車条件</h2><div class="form">${inp("depotLat", "センター緯度", 1)}${inp("depotLng", "センター経度", 1)}${inp("start", "出発時刻（例 7:00）")}${inp("end", "帰着の上限（例 19:00）")}${inp("speed", "平均速度 km/h", 1)}${inp("road", "道路係数（直線→道のり）", 1)}${inp("svcBase", "荷降ろし 基本 分/件", 1)}${inp("svcPer", "荷降ろし 追加 分/才", 1)}${inp("rangeKm", "自社便で回る範囲 km（これより遠い届先は自動で幹線へ。0＝使わない）", 1)}${inp("farTrunk", "範囲外の届先の行き先（幹線・路線の名前）")}${inp("topVehicles", "上に固定する車両（ドライバー名を , 区切り。配車画面・一覧・印刷でこの順に一番上）")}${inp("nayoseMerge", "同じ住所の届先を1つにまとめる（○でまとめる・空欄で別々。どちらでも納品時間はそろえる）")}${inp("tariffAddr", "タリフ距離（地区コード）の起点の住所")}${inp("tariffLat", "タリフ起点 緯度（空ならセンター）", 1)}${inp("tariffLng", "タリフ起点 経度（空ならセンター）", 1)}</div>
      <p class="hint">距離は直線距離×道路係数で見積もります。実際の所要時間に合わせて速度と係数を調整してください。1台1運行の計算です。</p></section>
    <section class="panel"><h2>位置の表（市区町村）</h2><p class="hint">店舗マスタに緯度・経度が無い届先は、この表の位置で計算します。「地域,市区町村,緯度,経度」を1行ずつ。</p>
      <textarea id="places" data-places rows="14" spellcheck="false" aria-label="位置の表">${esc((S.mEdit.places || []).map(p => p.join(",")).join("\n"))}</textarea></section></div>`;
}
function excelView() {
  return `<section class="panel"><h2>在庫・配車・請求SYS（Excel）からマスタを読み込む</h2><p>今お使いのExcelを選ぶと、荷主設定・店舗マスタ・商品マスタ・車両マスタ・業者割当・幹線一括・単価表・タリフ表をまとめて置き換えます。取込や配車の結果、出荷実績、在庫、請求の入力は消えません。</p>
    <label class="btn primary file">Excelを選ぶ<input type="file" accept=".xlsx,.xlsm" data-masterxls hidden></label>
    <p class="hint">Excelで保存したファイルを選んでください（数式の結果が入っている必要があります）。読み込み前に件数を確認できます。</p></section>
    <section class="panel"><h2>マスタをExcelで書き出す</h2><p>今のマスタ（店舗・商品・車両・業者割当・幹線一括）をExcelで保存します。</p><button data-act="xlsMaster">Excelで保存</button></section>`;
}
async function masterSave() {
  const t = S.mtab; const gd = GRIDS[t];
  try { busy(true, "保存中");
    if (gd && gd.arr) { const rows = S.mEdit.filter(r => String(r[0] ?? "").trim() || String(r[1] ?? "").trim());
      await saveChunks(t, rows, gd.size); if (t === "stores") S.stores = rows; else S.products = rows; }
    else if (gd) { S.cfg[gd.cfg] = S.mEdit.filter(r => Object.values(r).some(v => v !== "" && v !== true && v !== false && v != null)).map(r => gd.arrCfg ? r.map((x, i) => i === 0 ? String(x).trim() : x) : r); await saveConfig(); }
    else if (t === "nayose") { S.cfg.nayose = Object.fromEntries(Object.entries(S.mEdit).filter(([, v]) => v && (v.off || v.name || v.split))); await saveConfig(); }
    else if (t === "pins") { S.cfg.pinLinks = S.mEdit; S.pinCache = {}; await saveConfig(); }
    else if (t === "districts") { S.cfg.districts = Object.entries(S.mEdit).filter(([, v]) => Engine.num(v[0]) > 0 || String(v[1] || "").trim()).map(([k, v]) => { const j = S.ix.distIdx[k] || {}; return [k, j.area || v[2] || "", j.city || v[3] || "", v[0] === "" ? "" : Engine.num(v[0]), v[1] || ""]; }); await saveConfig(); }
    else if (t === "owners") { S.cfg.owners = S.mEdit; await saveConfig(); }
    else if (t === "prices") { Object.assign(S.cfg, { vtypes: S.mEdit.vtypes.filter(x => x.type), areaPrice: S.mEdit.areaPrice.filter(x => x.area), ranks: S.mEdit.ranks.filter(x => x.rank), rankRegions: S.mEdit.rankRegions, general: S.mEdit.general }); await saveConfig(); }
    else if (t === "dispatch") { S.cfg.dispatch = S.mEdit.dispatch; S.cfg.places = S.mEdit.places; await saveConfig(); }
    buildIx(); recompute(); startEdit(t); toast("保存しました"); render();
  } catch (e) { toast(dbErr(e), true); } finally { busy(false); }
}
const numIf = (v, isNum) => { if (!isNum) return v; const s = String(v).trim(); if (s === "") return ""; const n = Number(s.replace(/,/g, "")); return isNaN(n) ? s : n; };

function tariffInfo() { const t = S.tariff || {}; const n = (t.wLo || []).length; if (!n) return "<p>タリフ表がありません。下のボタンから読み込んでください。</p>";
  const o = (S.cfg.owners || []).find(x => x.deliv === "重量タリフ") || {};
  return `<p><b>${esc(t.name || "タリフ表")}</b>　${N(n)}行（重量〜${N(t.wHi[n - 1])}kg）×${N(t.dLo.length)}列（距離〜${N(t.dHi[t.dHi.length - 1])}km）</p>
    <p class="hint">届先ごとの合計重量と距離の「以上」の欄で引きます。${Engine.num(o.tariffSplitKg) ? `${N(Engine.num(o.tariffSplitKg))}kgを超える分は「${N(Engine.num(o.tariffSplitKg))}kgの金額×回数＋残りの金額」。` : ""}${Engine.num(o.tariffMult) && Engine.num(o.tariffMult) !== 1 ? `最後に×${Engine.num(o.tariffMult)}して円未満を四捨五入。` : ""}</p>`; }
function tariffTry() { const o = (S.cfg.owners || []).find(x => x.deliv === "重量タリフ") || {}; const w = Engine.num(S.tcW ?? 624), k = Engine.num(S.tcK ?? 21.2);
  if (!(w > 0) || !(k > 0)) return "重量と距離を入れると金額を表示します"; return esc(Engine.tariffCalc(S.tariff, k, w, o).note); }

function nayoseView() {
  const gs = S.nayose || []; const ownerOf = n => [...new Set(S.lines.filter(l => l.destOrig === n).map(l => l.owner))].join("・");
  const rows = gs.map(g => { const e = S.mEdit[g.key] || {}; const canon = e.name && g.names.includes(e.name) ? e.name : g.canon;
    return `<tr${e.off ? ' class="un"' : ""}><td class="mono meta">${esc(g.key.replace("|", " "))}</td><td>${g.names.map(n => `<div><span class="meta">${esc(ownerOf(n))}</span>　${esc(n)}</div>`).join("")}</td>
      <td><select data-ny="${esc(g.key)}:name" aria-label="代表の届先名">${g.names.map(n => `<option${n === canon ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></td>
      <td class="c"><input type="checkbox" data-ny="${esc(g.key.split("#")[0])}:split" ${(S.mEdit[g.key.split("#")[0]] || {}).split ? "checked" : ""} aria-label="会社ごとに分ける"></td>
      <td class="c"><input type="checkbox" data-ny="${esc(g.key)}:off" ${e.off ? "checked" : ""} aria-label="まとめない"></td></tr>`; }).join("");
  return `<section class="panel"><h2>名寄せ（住所が同じ届先を1つにまとめる）</h2>
    <p class="hint">取込データの住所（無ければ店舗マスタの住所）を「市区町村＋町名＋最初の番地」にそろえて比べ、同じ届先は荷主や店名が違っても1つの届先として配車します（同じ車・1か所の配送・換算と重量は合計）。表記のゆれ（番地／－／の、大字・字・町、全角半角、カッコ内）は無視します。</p>
    <p class="hint">下は ${fmtDate(S.date)} の取込でまとめた届先です。配車で使う名前（代表）を選べます。同じ建物に別の会社のセンターがある（GLPなど）ときは「会社ごとに分ける」、別の場所なのにまとまったときは「まとめない」にチェックして保存してください。分けた届先は納品時間もそろえません。出荷実績・請求は元の店名のまま記録します。</p>
    ${gs.length ? `<div class="tw"><table class="tbl edit"><thead><tr><th>住所（比べた形）</th><th>まとめた届先（荷主）</th><th>代表の届先名</th><th class="c">会社ごとに分ける</th><th class="c">まとめない</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p>この日の取込データには、住所が同じで名前の違う届先はありません。</p>`}</section>`;
}
function districtsView() {
  const q = S.mq.trim().replace(/\s/g, ""); const used = {}; S.lines.forEach(l => { if (l.district) { const k = l.district.slice(0, 5); used[k] = (used[k] || 0) + 1; } });
  const all = Object.values(S.ix.distIdx);
  let list = q ? all.filter(d => (d.code + d.area + d.city).includes(q)) : all.filter(d => used[d.code] || S.mEdit[d.code]);
  list.sort((a, b) => (used[b.code] ? 1 : 0) - (used[a.code] ? 1 : 0) || a.code.localeCompare(b.code));
  const missing = Object.keys(used).filter(k => !S.ix.distIdx[k]);
  const rows = list.slice(0, 200).map(d => { const o = S.mEdit[d.code] || ["", ""];
    return `<tr${used[d.code] ? ' class="hl"' : ""}><td class="mono">${esc(d.code)}</td><td>${esc(d.area)}</td><td>${esc(d.city)}</td><td class="r mono">${d.est ? N(d.est, 1) : "—"}</td>
      <td><input id="dk-${d.code}" data-dist="${d.code}:0" class="num" value="${esc(o[0])}" placeholder="${d.est ? N(d.est, 1) : ""}" aria-label="${esc(d.city)}の距離km"></td>
      <td><input id="dn-${d.code}" data-dist="${d.code}:1" value="${esc(o[1])}" aria-label="${esc(d.city)}の根拠"></td><td class="r mono">${used[d.code] ? used[d.code] + "行" : ""}</td></tr>`; }).join("");
  const info = S.jisInfo ? `<a href="${esc(S.jisInfo.url)}" target="_blank" rel="noopener">${esc(S.jisInfo.source)}</a>` : "（未読込）";
  return `<section class="panel"><p class="hint">地区コード（全国地方公共団体コードの上5桁）の一覧は、ネットの公開データ ${info} から ${N(S.jis.length)}件を入れています。大塚の取込データの地区コードでこの一覧を引き、距離を決めます。</p>
    <p class="hint">距離は、上書きの欄に数字があればその値、空なら「${esc(S.cfg.dispatch.tariffAddr || "センター")}から役所まで直線×道路係数（${N(Engine.num(S.cfg.dispatch.road) || 1.3, 2)}）」の推定です。起点は「配車条件」で変えられます。正式な道路距離があれば上書きしてください。</p>
    ${missing.length ? `<p class="warn-line">一覧に無い地区コード：${esc(missing.join("、"))}（距離は店舗マスタの距離kmを使います）</p>` : ""}
    <div class="search"><input type="search" id="mq" placeholder="地区コード・市区町村で検索（例 23219、小牧）" value="${esc(S.mq)}" aria-label="検索"><span class="meta">${q ? `${N(list.length)}件` : `今日の取込に出てくる地区と上書きのある地区 ${N(list.length)}件（全${N(all.length)}件は検索で）`}</span></div>
    <div class="tw grid"><table class="tbl edit"><thead><tr><th>地区コード</th><th>都道府県</th><th>市区町村</th><th class="r">推定km</th><th>距離km（上書き）</th><th>根拠</th><th class="r">今日</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

const pinKey = p => p.layer + "|" + p.name;
function pinsView() {
  const info = S.pinsInfo || {}; const by = {}; S.pins.forEach(p => by[p.layer] = (by[p.layer] || 0) + 1);
  const head = `<section class="panel"><h2>納品先マップ（Googleマイマップ）</h2>
    ${S.pins.length ? `<p><b>${esc(info.source || "マイマップ")}</b>　${Object.entries(by).map(([k, n]) => `${esc(k)} ${n}件`).join("・")}${info.at ? `<span class="meta">（${esc(String(info.at).slice(0, 10))} 取込）</span>` : ""}${info.url ? `　<a href="${esc(info.url)}" target="_blank" rel="noopener">マイマップを開く</a>` : ""}</p>` : "<p>まだ読み込んでいません。</p>"}
    <p class="hint">ピンの名前・説明欄（納品時間・大型不可・2ｔ以下・予約制など）・位置を、届先と自動で結びつけて使います。店舗マスタに緯度経度や納品時間が入っている届先は、店舗マスタを優先します。会社名が違うピンには結びつけません。</p>
    <label class="btn file">マイマップのKMLを読み込む<input type="file" accept=".kml,.xml" data-pinskml hidden></label>
    <p class="hint">マイマップを更新したら：マイマップの「⋮」→「KML/KMZにエクスポート」→「地図全体」を選び「.KMZ ではなく .KML にエクスポート」にチェック→ダウンロードしたファイルをここで読み込みます。</p></section>`;
  if (!S.pins.length) return head;
  const list = S.dels.slice().sort((a, b) => (a.kind === "trunk") - (b.kind === "trunk") || (!!a.pin) - (!!b.pin));
  const q = S.mq.trim();
  const rows = list.filter(d => !q || (d.dest + (d.pin ? d.pin.name : "")).includes(q)).map(d => {
    const link = S.mEdit[d.dest]; const cur = link === "-" ? null : link ? S.pins.find(p => pinKey(p) === link) : d.pinBy === "自動" ? d.pin : null;
    const inf = cur ? cur.info : null; const how = link === "-" ? "なし（手動）" : link ? "手動" : cur ? "自動" : "";
    return `<tr${!cur && d.kind !== "trunk" ? ' class="un"' : ""}><td>${esc(d.dest)}<div class="meta">${esc([...d.owners].join("・"))}　${esc(d.area)} ${esc(d.city)}${d.kind === "trunk" ? `　幹線（${esc(d.dec.who)}）` : ""}</div></td>
      <td>${cur ? `${esc(cur.layer)}「${esc(cur.name)}」` : '<span class="meta">結びつくピンなし</span>'}${how ? `<div class="meta">${esc(how)}</div>` : ""}</td>
      <td class="mono">${inf ? `${Solver.fmt(inf.ws)}〜${Solver.fmt(inf.we)}` : ""}</td><td>${cur ? esc(cur.desc) : ""}</td>
      <td><input list="pinlist" id="pl-${d.i}" data-pinlink="${esc(d.dest)}" placeholder="ピンを選ぶ・なし" value="${esc(link === "-" ? "なし" : link ? link.replace("|", "｜") : "")}" aria-label="${esc(d.dest)}のピン"></td></tr>`; }).join("");
  const dl = `<datalist id="pinlist"><option value="なし"></option><option value="自動"></option>${S.pins.map(p => `<option value="${esc(p.layer + "｜" + p.name)}">${esc(p.desc)}</option>`).join("")}</datalist>`;
  const matched = list.filter(d => d.pin && d.kind !== "trunk").length, nOwn = list.filter(d => d.kind !== "trunk").length;
  return head + `<section class="panel"><div class="row-between"><h2>今日の届先との結びつき <span class="mono">自社便の対象 ${matched} / ${nOwn}件</span></h2>
      <div class="search"><input type="search" id="mq" placeholder="届先・ピン名で検索" value="${esc(S.mq)}" aria-label="検索"></div></div>
    ${list.length ? `<p class="hint">違うピンに結びついているとき・結びついていないときは、右の欄でピンを選んで保存します（「なし」で結びつけない、「自動」で自動に戻す）。</p>
    <div class="tw grid"><table class="tbl edit"><thead><tr><th>届先</th><th>結びついたピン</th><th>時間</th><th>マップの説明</th><th style="min-width:16rem">変更</th></tr></thead><tbody>${rows}</tbody></table></div>${dl}` : '<p class="hint">取込をすると、その日の届先とピンの結びつきがここに出ます。</p>'}</section>`;
}

