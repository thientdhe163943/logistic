/* ===== 配車ボード（ドラッグで組む） ===== */
function vDispatch() {
  if (!S.lines.length) return `<section class="panel empty"><h2>${fmtDate(S.date)} 配送の取込データがありません</h2><p>先に「取込」で各社のデータを読み込んでください。</p><button class="primary" data-go="import">取込へ</button></section>`;
  const own = ownVehicles(); const dels = S.dels; const tot = dels.reduce((a, d) => a + d.sai, 0);
  const ownDone = dels.filter(d => d.kind === "own"), trunk = dels.filter(d => d.kind === "trunk"), un = dels.filter(d => !d.kind);
  const over = Object.values(S.routes).filter(r => !r.ev.ok).length;
  const conf = S.day.confirmed; const sum = a => a.reduce((x, d) => x + d.sai, 0);
  const lanes = [];
  // 未配車
  lanes.push(`<section class="lane lane-un" data-lane="__none" id="lane-un"><header class="lane-h"><div class="lh-top"><b>未配車</b><span class="mono">${un.length}件・${N(KZ(sum(un)), 1)}換算</span></div><div class="lh-sub">ここに置くと配車しません</div>${laneTotals(un)}<div class="ureg-jump">${unRegions(un).map(([a, ds], ri) => `<button type="button" data-ureg="${ri}">${esc(a.replace(/^(愛知|岐阜|三重|静岡)・/, ""))} ${ds.length}</button>`).join("")}</div><div class="preview" aria-live="polite"></div></header>
    <div class="lane-b" id="laneb-un">${unRegions(un).map(([a, ds], ri) => `<div class="ureg" id="ureg-${ri}"><div class="ureg-h"><b>${esc(a)}</b><span class="mono">${ds.length}件・${N(KZ(sum(ds)), 1)}換算</span></div><div class="ureg-b">${ds.map(d => dcard(d, null, conf)).join("")}</div></div>`).join("") || '<p class="lane-empty">未配車の届先はありません</p>'}</div></section>`);
  // 自社便
  own.forEach(v => {
    const r = S.routes[v.driver]; const e = r ? r.ev : null; const load = e ? e.load : 0, kg = e ? e.kg : 0;
    const pS = v.cap ? load / v.cap * 100 : 0, pK = v.capKg ? kg / v.capKg * 100 : 0, fill = Math.max(pS, pK);
    const lv = levelOf(fill);
    const iss = []; if (e && e.overLoad) iss.push(e.overKg && !(load > v.cap) ? `重量オーバー ${N(kg - v.capKg)}kg` : `積載オーバー ${N(KZ(load - v.cap), 1)}換算`); if (e && e.late) iss.push(`納品時間に遅れ ${e.late}件`); if (e && e.overTime) iss.push(`帰着が上限 ${esc(S.cfg.dispatch.end)} を超過`); if (e && e.vehNG) iss.push(`車格が合わない届先 ${e.vehNG}件`);
    let cS = 0, cK = 0;
    const cards = r ? e.rows.map((w, n) => { const o = S.dels[w.s]; cS += o.sai; cK += +o.weight || 0; const cum = Math.max(v.cap ? cS / v.cap * 100 : 0, v.capKg ? cK / v.capKg * 100 : 0); return dcard(o, { n: n + 1, w, cum, last: n === e.rows.length - 1 }, conf); }).join("") : '<p class="lane-empty">ここに届先をドラッグ</p>';
    lanes.push(`<section class="lane lv-${lv}" data-lane="${esc(v.driver)}"${v.free ? "" : ` data-cap="${v.cap}"`} data-load="${load}" data-capkg="${v.capKg}" data-kg="${kg}" data-fill="${fill.toFixed(1)}" id="lane-v${v.id}" style="--vc:${vColor(v.id)}">
      <header class="lane-h"><div class="lh-top"><b>${esc(v.driver)}</b><span class="meta">${esc(v.type)}・${esc(v.car)}${v.use === false ? "・自動配車に使わない" : ""}</span><span class="pill lvpill">${v.free ? "制限なし" : lv === "over" ? "超過" : lv === "full" ? "満タン" : N(fill, 0) + "%"}</span></div>
        ${v.free ? `<div class="meta">車格・積載の制限なし　${N(KZ(load), 1)}換算・${N(kg)}kg</div>` : `        <div class="meter"><span class="ml">換算</span><span class="mbar"><i style="width:${Math.min(100, pS).toFixed(1)}%" class="lv-${levelOf(pS)}"></i></span><span class="mono mv">${N(KZ(load), 0)}/${N(KZ(v.cap), 0)}換算 ${N(pS, 0)}%</span></div>
        <div class="meter"><span class="ml">重量</span><span class="mbar"><i style="width:${Math.min(100, pK).toFixed(1)}%" class="lv-${levelOf(pK)}"></i></span><span class="mono mv">${v.capKg ? `${N(kg)}/${N(v.capKg)}kg ${N(pK, 0)}%` : `${N(kg)}kg`}</span></div>`}
        <div class="lh-sub">${e ? `${r.order.length}件・${N(e.dist, 0)}km・${esc(S.cfg.dispatch.start)}発→${Solver.fmt(e.end)}帰着` : "空車"}${r ? `　<button class="linkbtn sm" data-mapwho="${esc(v.driver)}" data-scrollmap="1">地図</button>${routeLinks(r).map(l => ` <a class="glink" href="${l.url}" target="_blank" rel="noopener">Googleマップ${routeLinks(r).length > 1 ? "（" + esc(l.label) + "）" : ""}</a>`).join("")}` : ""}</div>${r ? laneTotals(r.order.map(i => S.dels[i])) : ""}
        ${r && r.manual ? `<div class="lh-sub"><span class="by by-手動">順番：手動</span>${conf ? "" : ` <button class="linkbtn sm" data-act="ordReset" data-who="${esc(v.driver)}">順番を自動に戻す</button>`}</div>` : ""}
        ${iss.length ? `<div class="issues">${iss.join("　")}</div>` : ""}<div class="preview" aria-live="polite"></div></header>
      <div class="lane-b tank" id="laneb-v${v.id}" style="--fill:${Math.min(100, fill).toFixed(1)}%">${cards}</div></section>`);
  });
  // 幹線・路線
  const trunks = (S.cfg.vehicles || []).filter(v => !isOwnVeh(v) && v.driver);
  const names = [...new Set(trunks.map(v => v.driver).concat(trunk.map(d => d.dec.who)))];
  const vendorBy = {}; S.lines.filter(l => l.assign).forEach(l => { const x = vendorBy[l.assign] || (vendorBy[l.assign] = { n: new Set(), sai: 0 }); x.n.add(l.dest); x.sai += l.sai; });
  const tsum = names.map(nm => ({ nm, ds: trunk.filter(d => d.dec.who === nm), vb: vendorBy[nm] })).filter(x => x.ds.length || x.vb);
  if (S.showTrunk) names.forEach((nm, ti) => { const ds = trunk.filter(d => d.dec.who === nm); const vb = vendorBy[nm];
    if (!ds.length && !vb && !trunks.some(v => v.driver === nm && /幹線/.test(v.type) && !/サンプル/.test(v.note || ""))) return;
    lanes.push(`<section class="lane lane-t" data-lane="${esc(nm)}" id="lane-t${ti}"><header class="lane-h"><div class="lh-top"><b>${esc(nm)}</b><span class="meta">幹線・路線</span></div>
      <div class="lh-load"><span class="mono">${ds.length}件・${N(KZ(sum(ds)), 1)}換算</span></div>${vb ? `<div class="lh-sub">業者割当で直接 ${vb.n.size}届先・${N(KZ(vb.sai), 1)}換算</div>` : ""}<div class="preview" aria-live="polite"></div></header>
      <div class="lane-b" id="laneb-t${ti}">${ds.map(d => dcard(d, null, conf)).join("") || '<p class="lane-empty">ここに届先をドラッグ</p>'}</div></section>`); });
  const rows = dels.map(d => { const seq = d.kind === "own" && S.routes[d.dec.who] ? S.routes[d.dec.who].order.indexOf(d.i) + 1 : "";
    return `<tr class="${!d.kind ? "un" : ""}"><td class="mono r">${d.i + 1}</td><td>${esc(d.dest)}</td><td>${esc(d.area)}</td><td>${esc(d.city)}</td>${S.cfg.owners.map(o => `<td class="r mono">${d.saiBy[o.name] ? N(KZ(d.saiBy[o.name]), 1) : ""}</td>`).join("")}<td class="r mono b">${N(KZ(d.sai), 1)}</td><td class="r mono">${N(d.weight)}</td><td>${esc(d.dec.who || "未配車")}<small>${esc(d.dec.by)}</small></td><td class="mono r">${seq}</td></tr>`; }).join("");
  const manualN = (S.day.assign || []).filter(a => a[2]).length;
  return `<section class="intro row-between"><div><h1>${fmtDate(S.date)} 配送の配車</h1><p>${N(dels.length)}届先・${N(KZ(tot), 0)}換算。${conf ? "出荷確定済みのため変更できません。" : (dview() !== "board" ? "「残りを自動配車」で組んだ結果を一覧で確認し、担当の欄で車両を変えて仕上げます。量はすべて換算（才数÷" + N(Engine.num(S.cfg.general.kanzanSai) || 1.72, 2) + "）です。" : "届先の箱を車両の列へドラッグして組みます（スマホは長押ししてから動かす）。並び順と到着時刻は自動で計算します。")}</p></div>
      <div class="btns"><button data-act="addVeh">＋ 車両を追加</button><button data-act="print">印刷</button>${conf ? `<button data-act="unconfirm">確定を取り消す</button>` : `${manualN ? `<button data-act="clearManual">手で動かした分を戻す（${manualN}件）</button>` : ""}<button class="primary" data-act="auto">残りを自動配車</button><button data-act="confirm">出荷確定</button>`}</div></section>
    <div class="tiles">${tile("自社便", `${Object.keys(S.routes).length}<small>/ ${own.length}台</small>`)}${tile("自社便に配車", `${ownDone.length}<small>件 ${N(KZ(sum(ownDone)), 0)}換算</small>`)}${tile("幹線・路線", `${trunk.length}<small>件 ${N(KZ(sum(trunk)), 0)}換算</small>`)}${tile("未配車", `${un.length}<small>件 ${N(KZ(sum(un)), 0)}換算</small>`, un.length > 0)}</div>
    ${over ? `<p class="warn-line">要確認の車両が ${over}台 あります（積載・時間指定・帰着）。</p>` : ""}
    <div class="seg" role="tablist" aria-label="表示">${[["list", "一覧（換算）"], ["board", "ボードで組む"]].map(([k, l]) => `<button role="tab" aria-selected="${dview() === k}" data-dview="${k}">${l}</button>`).join("")}${dview() === "list" ? `<span class="meta">自動配車の結果を一覧で確認し、担当の欄で車両を変えて仕上げます。細かい順番やドラッグはボードで。</span>` : ""}<button data-act="xlsDlist" class="ml-auto">一覧をExcelで保存</button></div>
    ${dview() === "list" ? dlist(conf) : `<div class="board${conf ? " locked" : ""}" id="board">${lanes.join("")}</div>`}
    <section class="panel trunkbox"${dview() !== "board" ? " hidden" : ""}><div class="row-between"><h2>幹線・路線に自動で回した届先 <span class="mono">${trunk.length}件・${N(KZ(sum(trunk)), 1)}換算</span></h2><button data-act="toggleTrunk">${S.showTrunk ? "幹線の列を隠す" : "幹線の列もボードに出す"}</button></div>
      <p class="hint">幹線一括（県・市区町村）、業者割当、センターから ${N(Engine.num((S.cfg.dispatch || {}).rangeKm ?? 100))}km より遠い届先（→${esc((S.cfg.dispatch || {}).farTrunk ?? "路線便")}）は自動で幹線に回し、上のボードからは外しています。自社便で運びたいときは、列を出して箱をドラッグしてください。</p>
      <div class="tsum">${tsum.map(x => `<details><summary><b>${esc(x.nm)}</b><span class="mono">${x.ds.length}件・${N(KZ(sum(x.ds)), 1)}換算${x.vb ? `　＋業者割当 ${x.vb.n.size}届先・${N(KZ(x.vb.sai), 1)}換算` : ""}</span></summary><ul>${x.ds.map(d => `<li>${esc(d.dest)}<span class="meta">${esc(d.area)} ${esc(d.city)}・${N(KZ(d.sai), 1)}換算・${esc(d.dec.by.replace(/^一括/, ""))}</span></li>`).join("")}</ul></details>`).join("") || '<p class="hint">ありません</p>'}</div></section>
    <p class="hint">箱の印：<span class="by by-手動">手動</span> 手で動かした　<span class="by by-固定">固定</span> 店舗マスタの固定ドライバー　<span class="by by-一括">一括</span> 幹線一括　<span class="by by-自動">自動</span> 自動配車。手で動かした箱は「↺」で元の決まり方に戻せます。</p>
    <section class="panel"><h2>地図</h2><p class="hint">ホイールで拡大・縮小、ドラッグで移動できます。点にマウスを置くと届先・到着時刻、押すとボードの箱へ移動します。箱にマウスを置くと地図の点が光ります。実際の道路は「Googleマップで開く」で確認できます。</p><div class="mapbox" id="map"></div><div class="legend chips" id="legend"></div></section>
    <div class="split1"><section class="panel"><details><summary>配車表（一覧）</summary><div class="tw"><table class="tbl dt"><thead><tr><th class="r">No</th><th>届先</th><th>地域</th><th>市区町村</th>${S.cfg.owners.map(o => `<th class="r">${esc(o.name)}<br>換算</th>`).join("")}<th class="r">合計<br>換算</th><th class="r">重量<br>kg</th><th>配車</th><th class="r">順</th></tr></thead><tbody>${rows}</tbody></table></div></details></section></div>`;
}
function tariffLine(d) { const ls = S.lines.filter(l => l.dest === d.dest && l.tariffNote && l.own); if (!ls.length) return "";
  return ls.map(l => `<div class="dc-tariff mono" title="${esc(l.owner)}の重量タリフ（距離：${esc(l.kmSrc || "")}）">${esc(l.owner)}タリフ ${esc(l.tariffNote)}</div>`).join(""); }
function laneTotals(ds) { if (!ds.length) return ""; const q = ds.reduce((a, d) => a + d.qty, 0), k = ds.reduce((a, d) => a + d.weight, 0), f = ds.reduce((a, d) => a + d.fee, 0);
  return `<div class="lh-tot mono">${N(q)}ｹｰｽ・${N(k)}kg・${yen(f)}</div>`; }
function levelOf(p) { return p > 100.05 ? "over" : p >= 99.5 ? "full" : p >= 80 ? "warn" : "ok"; }
/* 画面に出す届先名：名寄せした代表名ではなく、その箱の元データの届先名（複数あれば「／」でつなぐ） */
function origNames(key) { const ns = []; S.lines.forEach(l => { if (l.dest === key && l.destOrig && !ns.includes(baseDest(l.destOrig))) ns.push(baseDest(l.destOrig)); }); return ns.length ? ns : [baseDest(key)]; }
function dcard(d, stop, conf) {
  const by = (d.dec.by || "").replace(/\(.+\)/, "").replace("手動", "手動");
  const tw = d.ws != null || d.we != null ? `${Solver.fmt(d.ws)}〜${Solver.fmt(d.we)}` : "";
  const lim = d.maxT != null ? (d.maxT <= 2 ? `${d.maxT}t以下` : d.maxT === 8 ? "大型不可" : `${d.maxT}t以下`) : d.minT != null ? `${Math.floor(d.minT)}t以下不可` : "";
  const st = stop ? (stop.w.vehNG ? '<span class="pill p-bad">車格NG</span>' : "") + (stop.w.late ? '<span class="pill p-bad">遅れ</span>' : stop.w.wait > 1 ? `<span class="pill p-warn">待ち${Math.round(stop.w.wait)}分</span>` : "") : "";
  const dots = Object.keys(d.saiBy).map(o => `<i style="--oc:${ownerColor(o)}" title="${esc(o)} ${N(KZ(d.saiBy[o]), 1)}換算"></i>`).join("");
  const manual = d.dec.by.startsWith("手動");
  const cum = stop && stop.cum != null ? ` lvc lv-${levelOf(stop.cum)}` : "";
  return `<div class="dcard${conf ? "" : " grab"}${cum}" data-di="${d.i}" aria-label="${esc(origNames(d.dest).join("／"))} ${N(KZ(d.sai), 1)}換算"${stop && stop.cum != null ? ` title="ここまでの積載 ${N(stop.cum, 0)}%"` : ""}>
    <div class="dc-top">${stop ? `<span class="seq">${stop.n}</span>` : ""}<span class="dc-name">${esc(origNames(d.dest).join("／"))}</span><span class="dc-sai mono">${N(KZ(d.sai), 1)}</span></div>
    <div class="dc-sub"><span>${esc(d.area)} ${esc(d.city)}</span>${d.q === "県" ? '<span class="pill p-warn">位置:県</span>' : d.q == null ? `<span class="pill p-bad" title="${S.ix.dest[d.dest] ? "市区町村が位置の表にありません" : "店舗マスタ未登録・住所なし"}">位置不明</span>` : ""}${!S.ix.dest[d.dest] ? '<span class="pill p-warn">店舗未登録</span>' : ""}</div>
    ${d.pin || lim || (d.tags || []).length ? `<div class="dc-pin" title="${esc(d.pin ? `納品先マップ：${d.pin.layer}「${d.pin.name}」${d.note ? " — " + d.note : ""}（${d.pinBy}）` : "")}">${lim ? `<span class="pill p-warn">${esc(lim)}</span>` : ""}${(d.tags || []).map(t => `<span class="tagc">${esc(t)}</span>`).join("")}${d.pin ? `<span class="pin-src">地図「${esc(d.pin.name)}」</span>` : ""}</div>` : ""}
    ${d.dec.by === "遅れ回避" ? `<div class="dc-late">${esc(d.dec.note)}</div>` : ""}${(() => { const ls = S.lines.filter(l => l.dest === d.dest); const by = {}; ls.forEach(l => by[l.destOrig] = (by[l.destOrig] || 0) + l.qty); const ks = Object.keys(by); return ks.length > 1 ? `<div class="dc-merge" title="住所が同じなので1つの納品先にまとめています">内訳：${ks.map(k => `${esc(k)} ${N(by[k])}ｹｰｽ`).join("／")}</div>` : ""; })()}<div class="dc-nums mono"><span>${N(d.qty)}<small>ｹｰｽ</small></span><span>${N(d.weight)}<small>kg</small></span><span>${yen(d.fee)}</span></div>${tariffLine(d)}
    ${Object.keys(d.by || {}).length > 1 ? `<div class="dc-own">${Object.entries(d.by).map(([o, x]) => `<span style="--oc:${ownerColor(o)}"><i></i>${esc(o)} ${N(x.qty)}ｹｰｽ・${N(x.kg)}kg・${yen(x.fee)}</span>`).join("")}</div>` : `<div class="dc-own one">${Object.entries(d.by || {}).map(([o]) => `<span style="--oc:${ownerColor(o)}"><i></i>${esc(o)}</span>`).join("")}</div>`}
    <div class="dc-foot">${stop && !conf ? `<span class="mvbtns"><button class="mv" data-mv="${d.i}:-1" aria-label="${esc(d.dest)}を1つ前へ" title="1つ前へ"${stop.n === 1 ? " disabled" : ""}>◀</button><button class="mv" data-mv="${d.i}:1" aria-label="${esc(d.dest)}を1つ後ろへ" title="1つ後ろへ"${stop.last ? " disabled" : ""}>▶</button></span>` : ""}${stop ? `<span class="mono">${Solver.fmt(stop.w.arrive)}着</span>` : ""}${tw ? `<span class="mono tw-chip"${d.twShared ? ` title="同じ住所の「${esc(d.twShared)}」の納品時間に合わせています"` : ""}>指定 ${tw}${d.twShared ? "（同住所）" : ""}</span>` : ""}${st}${by ? `<span class="by by-${esc(by)}">${esc(by)}</span>` : ""}${manual && !conf ? `<button class="reset" data-reset="${d.i}" title="元の決まり方に戻す" aria-label="${esc(d.dest)}を元の決まり方に戻す">↺</button>` : ""}</div></div>`;
}

/* ---------- ドラッグ操作（マウス・タッチ共通） ---------- */
const Drag = { d: null };
function laneAt(x, y) { const el = document.elementFromPoint(x, y); return el ? el.closest("[data-lane]") : null; }
function clearPreview() { document.querySelectorAll(".lane.over-lane").forEach(l => { l.classList.remove("over-lane", "over-cap", "forbid", "previewing", "pv-ok", "pv-warn", "pv-full", "pv-over"); const bd = l.querySelector(".lane-b"); if (bd) bd.style.removeProperty("--fill2"); }); document.querySelectorAll(".lane .preview").forEach(p => p.textContent = ""); }
function showPreview(lane, d) {
  clearPreview(); if (!lane) return; lane.classList.add("over-lane"); lane.dataset.forbid = "";
  const p = lane.querySelector(".preview"); if (!p) return;
  if (lane.dataset.lane === d.dec.who || (lane.dataset.lane === "__none" && !d.dec.who)) { p.textContent = S.routes[d.dec.who] ? "↔ 置いた位置に配送順を入れ替え" : "（今と同じ）"; return; }
  if (lane.dataset.cap) {
    const c = canPlace(d, lane.dataset.lane); const cap = +lane.dataset.cap, capKg = +lane.dataset.capkg;
    const s2 = +lane.dataset.load + d.sai, k2 = +lane.dataset.kg + (+d.weight || 0); const f2 = Math.max(cap ? s2 / cap * 100 : 0, capKg ? k2 / capKg * 100 : 0);
    const body = lane.querySelector(".lane-b"); if (body) body.style.setProperty("--fill2", Math.min(100, f2).toFixed(1) + "%");
    lane.classList.add("previewing", "pv-" + levelOf(f2));
    if (!c.ok) { lane.classList.add("forbid"); lane.dataset.forbid = c.reason; p.textContent = "✕ " + c.reason; return; }
    p.textContent = (c.warn ? "⚠ " + c.warn + "（置けます）　" : "") + `＋${N(KZ(d.sai), 1)}換算・${N(d.weight)}kg → ${N(f2, 0)}%${f2 > 100.05 ? "（超過）" : f2 >= 99.5 ? "（満タン）" : ""}`;
    if (c.warn) lane.classList.add("over-cap");
    if (f2 > 100.05) lane.classList.add("over-cap");
  }
  else p.textContent = lane.dataset.lane === "__none" ? "未配車にする" : `${lane.dataset.lane}へ`;
}
function endDrag(drop) {
  const g = Drag.d; if (!g) return; Drag.d = null;
  clearTimeout(g.timer); cancelAnimationFrame(g.raf || 0);
  if (g.ghost) g.ghost.remove(); g.card.classList.remove("lifting", "dragging"); document.body.classList.remove("dragmode");
  clearPreview(); insMark(null);
  if (drop && g.active) { const lane = laneAt(g.x, g.y); const d = S.dels[g.di]; if (lane && d) {
    const target = lane.dataset.lane; const same = target === d.dec.who || (target === "__none" && !d.dec.who);
    if (same && S.routes[target]) { const ni = insIndex(lane, g); const cur = S.routes[target].order.map(i => S.dels[i].dest).filter(n => n !== d.dest); cur.splice(ni, 0, d.dest);
      if (cur.join("|") !== S.routes[target].order.map(i => S.dels[i].dest).join("|")) setOrder(target, cur); }
    else if (!same && lane.dataset.forbid) { toast(lane.dataset.forbid, true); }
    else if (!same) { setAssign(d.dest, target); toast(target === "__none" ? `${d.dest} を未配車にしました` : `${d.dest} を ${target} に積みました`); } } }
}
function startActive(g) {
  g.active = true; g.card.classList.remove("lifting"); g.card.classList.add("dragging"); document.body.classList.add("dragmode");
  const r = g.card.getBoundingClientRect(); const gh = g.card.cloneNode(true); gh.classList.remove("dragging", "lifting"); gh.classList.add("ghost"); gh.style.width = r.width + "px";
  gh.removeAttribute("id"); document.body.appendChild(gh); g.ghost = gh; g.offX = g.x - r.left; g.offY = g.y - r.top; moveGhost(g);
  if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) {}
  const loop = () => { if (!Drag.d) return; autoScroll(g); g.raf = requestAnimationFrame(loop); }; g.raf = requestAnimationFrame(loop);
}
function moveGhost(g) { if (g.ghost) g.ghost.style.transform = `translate(${g.x - g.offX}px,${g.y - g.offY}px) rotate(1.5deg)`; }
function autoScroll(g) {
  const b = $("#board"); if (b) { const r = b.getBoundingClientRect(); if (g.y > r.top && g.y < r.bottom) { if (g.x < r.left + 50) b.scrollLeft -= 14; else if (g.x > r.right - 50) b.scrollLeft += 14; } }
  const lane = laneAt(g.x, g.y); const lb = lane && lane.querySelector(".lane-b");
  if (lb) { const r = lb.getBoundingClientRect(); if (g.y < r.top + 40 && g.y > r.top - 10) lb.scrollTop -= 10; else if (g.y > r.bottom - 40 && g.y < r.bottom + 10) lb.scrollTop += 10; if (g.y > r.top && g.y < r.bottom) { if (g.x < r.left + 40 && g.x > r.left - 10) lb.scrollLeft -= 12; else if (g.x > r.right - 40 && g.x < r.right + 10) lb.scrollLeft += 12; } }
  if (g.y < 70) window.scrollBy(0, -12); else if (g.y > innerHeight - 50) window.scrollBy(0, 12);
  const d = S.dels[g.di]; const l2 = laneAt(g.x, g.y); if (l2 !== g.lane) { g.lane = l2; if (d) showPreview(l2, d); }
  insMark(l2, g);
}
document.addEventListener("pointerdown", e => {
  if (e.button > 0) return; const card = e.target.closest(".dcard.grab"); if (!card || e.target.closest("button")) return;
  const g = { card, di: +card.dataset.di, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, active: false, touch: e.pointerType !== "mouse", pid: e.pointerId };
  Drag.d = g;
  if (g.touch) { card.classList.add("lifting"); g.timer = setTimeout(() => { if (Drag.d === g) { try { card.setPointerCapture(g.pid); } catch (x) {} startActive(g); } }, 350); }
});
document.addEventListener("pointermove", e => {
  const g = Drag.d; if (!g || e.pointerId !== g.pid) return; g.x = e.clientX; g.y = e.clientY;
  if (!g.active) { const dist = Math.hypot(g.x - g.sx, g.y - g.sy);
    if (g.touch) { if (dist > 10) endDrag(false); return; }   // 長押し前に動いたらスクロール
    if (dist > 5) startActive(g); else return; }
  e.preventDefault(); moveGhost(g);
}, { passive: false });
document.addEventListener("pointerup", e => { if (Drag.d && e.pointerId === Drag.d.pid) endDrag(true); });
document.addEventListener("pointercancel", e => { if (Drag.d && e.pointerId === Drag.d.pid) endDrag(false); });
document.addEventListener("touchmove", e => { if (Drag.d && Drag.d.active) e.preventDefault(); }, { passive: false });
document.addEventListener("contextmenu", e => { if (e.target.closest(".dcard.grab")) e.preventDefault(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && Drag.d) endDrag(false); });

/* ===== 一覧（換算）：車両ごとに届先を並べ、最後に換算の合計と車両名（Excelの配車表と同じ形） ===== */
/* ボードの未配車：地域ごとのかたまりに分ける */
function unRegions(un) { const m = new Map(); un.forEach(d => { const a = regionOf(d.area, d.city); (m.get(a) || m.set(a, []).get(a)).push(d); });
  const rank = a => { const i = REGION_ORDER.indexOf(a); if (i >= 0) return i; const p = a.split("・")[0]; const j = REGION_ORDER.findIndex(x => x.startsWith(p + "・")); return j >= 0 ? j + 0.5 : 900 + (a === "住所不明" ? 99 : 0); };
  return [...m.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], "ja")).map(([a, ds]) => [a, ds.sort((p, q) => (p.city || "").localeCompare(q.city || "", "ja") || p.dest.localeCompare(q.dest, "ja"))]); }
function dview() { return S.dview || "list"; }
function dlGroups() {
  const fm = Solver.fmt; const k = Engine.num(S.cfg.general.kanzanSai) || 1.72;
  // 1行＝1届先。荷主が違っても同じ届先はまとめ、換算・重量・ケースは合計（荷主ごとの内訳も持つ）
  const rowOf = (who, l, d, seq) => ({ who, date: l.date || "", pref: l.area, city: l.city || "", dest: l.dest, addr: (l.addr || ((S.ix.dest[l.dest] || {}).text || "").replace(/^取込の住所：/, "")).trim(), qty: 0, kg: 0, kz: 0, by: {}, tw: d && (d.ws != null || d.we != null) ? `${fm(d.ws)}〜${fm(d.we)}` : "", seq, d, vendor: !l.own });
  const add = (m, key, who, l, d, seq) => { const x = m.get(key) || rowOf(who, l, d, seq); const z = l.sai / k;
    x.qty += l.qty; x.kg += l.weight; x.kz += z; const b = x.by[l.owner] || (x.by[l.owner] = { store: l.store, name: l.destOrig || l.dest, qty: 0, kg: 0, kz: 0 }); b.qty += l.qty; b.kg += l.weight; b.kz += z; if (!b.store) b.store = l.store; m.set(key, x); };
  const near = (a, b) => a.pref.localeCompare(b.pref, "ja") || a.city.localeCompare(b.city, "ja") || a.dest.localeCompare(b.dest, "ja");
  const groups = [];
  ownVehicles().forEach(v => { const r = S.routes[v.driver]; const m = new Map();
    if (r) r.order.forEach((i, n) => { const d = S.dels[i]; S.lines.filter(l => l.own && l.dest === d.dest && l.who === v.driver).forEach(l => add(m, l.dest, v.driver, l, d, n + 1)); });
    groups.push({ who: v.driver, v, own: true, top: v.top, rows: [...m.values()], cap: (v.cap || 0) / k }); });
  const tw = []; S.dels.forEach(d => { if (d.kind === "trunk" && !tw.includes(d.dec.who)) tw.push(d.dec.who); }); S.lines.forEach(l => { if (!l.own && l.assign && !tw.includes(l.assign)) tw.push(l.assign); });
  tw.forEach(w => { const m = new Map();
    S.lines.forEach(l => { const d = S.dels.find(z => z.dest === l.dest); if (l.own ? (d && d.kind === "trunk" && d.dec.who === w) : l.assign === w) add(m, l.dest + (l.own ? "" : "|v"), w, l, l.own ? d : null, ""); });
    groups.push({ who: w, v: vehByDriver(w), own: false, rows: [...m.values()].sort(near), cap: 0 }); });
  const mu = new Map(); S.dels.filter(d => !d.dec.who).forEach(d => S.lines.filter(l => l.own && l.dest === d.dest).forEach(l => add(mu, l.dest, "", l, d, "")));
  groups.push({ who: "", own: false, rows: [...mu.values()].sort(near), cap: 0 });
  return groups.filter(g => g.rows.length || g.top);
}
/* 地域分け（愛知・岐阜・三重・静岡は地域まで、ほかは県） */
const REGION_DEF = [
  ["愛知", "名古屋市", ["名古屋市"]],
  ["愛知", "尾張西部", ["一宮市", "稲沢市", "津島市", "愛西市", "弥富市", "あま市", "清須市", "北名古屋市", "大治町", "蟹江町", "飛島村"]],
  ["愛知", "尾張北部", ["春日井市", "小牧市", "犬山市", "江南市", "岩倉市", "豊山町", "大口町", "扶桑町"]],
  ["愛知", "尾張東部", ["瀬戸市", "尾張旭市", "日進市", "長久手市", "豊明市", "東郷町"]],
  ["愛知", "知多", ["半田市", "常滑市", "東海市", "大府市", "知多市", "阿久比町", "東浦町", "南知多町", "美浜町", "武豊町"]],
  ["愛知", "西三河", ["岡崎市", "碧南市", "刈谷市", "豊田市", "安城市", "西尾市", "知立市", "高浜市", "みよし市", "幸田町"]],
  ["愛知", "東三河", ["豊橋市", "豊川市", "蒲郡市", "新城市", "田原市", "設楽町", "東栄町", "豊根村"]],
  ["岐阜", "岐阜", ["岐阜市", "羽島市", "各務原市", "山県市", "瑞穂市", "本巣市", "岐南町", "笠松町", "北方町"]],
  ["岐阜", "西濃", ["大垣市", "海津市", "養老町", "垂井町", "関ケ原町", "関ヶ原町", "神戸町", "輪之内町", "安八町", "揖斐川町", "大野町", "池田町"]],
  ["岐阜", "中濃", ["関市", "美濃市", "美濃加茂市", "可児市", "郡上市", "坂祝町", "富加町", "川辺町", "七宗町", "八百津町", "白川町", "東白川村", "御嵩町"]],
  ["岐阜", "東濃", ["多治見市", "中津川市", "瑞浪市", "恵那市", "土岐市"]],
  ["岐阜", "飛騨", ["高山市", "飛騨市", "下呂市", "白川村"]],
  ["三重", "北勢", ["四日市市", "桑名市", "鈴鹿市", "亀山市", "いなべ市", "木曽岬町", "東員町", "菰野町", "朝日町", "川越町"]],
  ["三重", "中勢", ["津市"]],
  ["三重", "南勢", ["松阪市", "伊勢市", "鳥羽市", "志摩市", "多気町", "明和町", "大台町", "玉城町", "度会町", "大紀町", "南伊勢町"]],
  ["三重", "伊賀", ["伊賀市", "名張市"]],
  ["三重", "東紀州", ["尾鷲市", "熊野市", "紀北町", "御浜町", "紀宝町"]],
  ["静岡", "西部", ["浜松市", "磐田市", "掛川市", "袋井市", "湖西市", "御前崎市", "菊川市", "森町"]],
  ["静岡", "中部", ["静岡市", "島田市", "焼津市", "藤枝市", "牧之原市", "吉田町", "川根本町"]],
  ["静岡", "東部", ["沼津市", "三島市", "富士宮市", "伊東市", "富士市", "熱海市", "御殿場市", "裾野市", "伊豆市", "伊豆の国市", "下田市", "函南町", "清水町", "長泉町", "小山町", "東伊豆町", "河津町", "南伊豆町", "松崎町", "西伊豆町"]]];
const REGION_ORDER = REGION_DEF.map(r => r[0] + "・" + r[1]);
function regionOf(pref, city) { const p = String(pref || "").replace(/[都府県]$/, ""); const c = String(city || "").replace(/^.+?郡/, "");
  const r = REGION_DEF.find(([rp, , cs]) => rp === p && cs.some(x => c.startsWith(x))); if (r) return r[0] + "・" + r[1];
  return p ? (REGION_DEF.some(x => x[0] === p) ? p + "・その他" : p) : "住所不明"; }
function dlAreaGroups() {
  const m = new Map(); dlGroups().forEach(g => g.rows.forEach(x => { const a = regionOf(x.pref, x.city); const r = { ...x, who: g.who };
    (m.get(a) || m.set(a, []).get(a)).push(r); }));
  const rank = a => { const i = REGION_ORDER.indexOf(a); if (i >= 0) return i; const p = a.split("・")[0]; const j = REGION_ORDER.findIndex(x => x.startsWith(p + "・")); return j >= 0 ? j + 0.5 : 900 + (a === "住所不明" ? 99 : 0); };
  return [...m.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], "ja")).map(([area, rows]) => ({ area, who: null, own: false, cap: 0,
    rows: rows.sort((a, b) => (a.city || "").localeCompare(b.city || "", "ja") || a.dest.localeCompare(b.dest, "ja")) }));
}
function dlOptions(cur) {
  const own = ownVehicles(); const tr = (S.cfg.vehicles || []).filter(v => !isOwnVeh(v));
  return `<option value="__rule">（自動に戻す）</option><option value="__none"${!cur ? " selected" : ""}>未配車</option><optgroup label="自社便">${own.map(v => `<option${v.driver === cur ? " selected" : ""}>${esc(v.driver)}</option>`).join("")}</optgroup><optgroup label="幹線・路線">${tr.map(v => `<option${v.driver === cur ? " selected" : ""}>${esc(v.driver)}</option>`).join("")}</optgroup>`;
}
/* 未配車は地域ごとに分ける */
function unByRegion(gs) { const out = []; gs.forEach(g => { if (g.who || g.area || !g.rows.length) { out.push(g); return; }
  const m = new Map(); g.rows.forEach(x => { const a = regionOf(x.pref, x.city); (m.get(a) || m.set(a, []).get(a)).push(x); });
  const rank = a => { const i = REGION_ORDER.indexOf(a); if (i >= 0) return i; const p = a.split("・")[0]; const j = REGION_ORDER.findIndex(x => x.startsWith(p + "・")); return j >= 0 ? j + 0.5 : 900 + (a === "住所不明" ? 99 : 0); };
  [...m.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], "ja")).forEach(([a, rows]) => out.push({ ...g, region: a, rows: rows.sort((p, q) => (p.city || "").localeCompare(q.city || "", "ja") || p.dest.localeCompare(q.dest, "ja")) })); }); return out; }
function dlist(conf, byArea) {
  const gs = byArea ? dlAreaGroups() : unByRegion(dlGroups()); const multi = S.cfg.owners.length > 1;
  const brk = x => { const os = Object.keys(x.by); const nm = o => x.by[o].name && !origNames(x.dest).includes(x.by[o].name) ? `「${esc(x.by[o].name)}」` : ""; return os.length > 1 || os.some(o => nm(o)) ? `<div class="dl-by">${os.map(o => `<span><i style="--oc:${ownerColor(o)}"></i>${esc(o)}${nm(o)} ${N(x.by[o].kz, 2)}換算・${N(x.by[o].kg, 1)}kg・${N(x.by[o].qty)}ｹｰｽ</span>`).join("")}</div>` : ""; };
  const body = gs.map(g => { const t = g.rows.reduce((a, x) => ({ q: a.q + x.qty, k: a.k + x.kg, z: a.z + x.kz }), { q: 0, k: 0, z: 0 });
    const pct = g.cap ? t.z / g.cap * 100 : null; const lv = pct == null ? "" : levelOf(pct);
    const v = g.v; const label = g.area || g.who || (g.region ? "未配車　" + g.region : "未配車");
    const whoSum = g.area ? (() => { const c = {}; g.rows.forEach(x => { const w = x.who || "未配車"; c[w] = (c[w] || 0) + 1; }); return Object.entries(c).map(([w, n]) => `${w} ${n}`).join("・"); })() : "";
    return (g.rows.length ? "" : `<tr class="dl-empty"><td colspan="${multi ? 10 : 9}" class="meta">配車なし</td></tr>`) + g.rows.map(x => { const os = Object.keys(x.by); const W = g.area ? x.who : g.who;
      return `<tr${x.d ? ` data-di="${x.d.i}"` : ""}${os.length > 1 ? ' class="dl-multi"' : ""}>${multi ? `<td class="nw">${os.map(o => `<span class="otag" style="--oc:${ownerColor(o)}">${esc(o)}</span>`).join("<br>")}</td>` : ""}<td class="nw">${esc(x.pref)}${(g.area || g.region) && x.city ? `<div class="meta">${esc(x.city)}</div>` : ""}</td><td class="mono">${os.map(o => esc(x.by[o].store || "")).join("<br>")}</td><td><b>${esc(origNames(x.dest).join("／"))}</b>${x.d && x.d.dec.by === "遅れ回避" ? `<div class="dc-late">${esc(x.d.dec.note)}</div>` : ""}${brk(x)}</td><td class="meta">${esc(x.addr)}</td><td class="r mono">${N(x.qty)}</td><td class="r mono">${N(x.kg, 1)}</td><td class="r mono b">${N(x.kz, 2)}</td><td class="mono nw"${x.d && x.d.twShared ? ` title="同じ住所の「${esc(x.d.twShared)}」の納品時間に合わせています"` : ""}>${esc(x.tw)}${x.d && x.d.twShared && x.tw ? `<div class="meta">同住所</div>` : ""}${(() => { const r = x.d && S.routes[W]; const w = r && r.ev.rows.find(z => z.s === x.d.i); return w && w.late ? `<div class="dc-late">遅れ ${Solver.fmt(w.arrive)}着</div>` : ""; })()}</td>
      <td class="nw">${x.vendor ? `<span class="meta">業者割当</span>` : conf ? esc(W || "未配車") : `<select data-assign="${escK(x.dest)}" aria-label="${esc(x.dest)}の担当">${dlOptions(W)}</select>`}${x.seq ? `<span class="seq sm">${x.seq}</span>` : ""}</td></tr>`; }).join("")
      + `<tr class="dl-sum${g.who || g.area ? "" : " un"}${g.area ? " dl-area" : ""}"><td colspan="${multi ? 5 : 4}" class="r">${g.rows.length}届先</td><td class="r mono">${N(t.q)}</td><td class="r mono">${N(t.k, 1)}</td><td class="r mono b">${N(t.z, 2)}</td><td class="r mono nw">${g.cap ? `/ ${N(g.cap, 0)}` : ""}${pct != null ? `<span class="pill lv-${lv}">${N(pct, 0)}%</span>` : ""}</td><td class="dl-who">${esc(label)}<small>${g.area ? esc(" " + whoSum) : v ? esc(" " + (v.type || "") + "・" + (v.company || "")) : ""}</small></td></tr><tr class="dl-gap"><td colspan="${multi ? 10 : 9}"></td></tr>`; }).join("");
  return `<section class="panel dlist"><p class="hint">1行＝1届先・1メーカーです。同じ納品先（住所が同じ帳合違いを含む）はメーカーごとに分かれた行になり、配送順は隣同士に並びます。</p><div class="tw"><table class="tbl"><thead><tr>${multi ? "<th>荷主</th>" : ""}<th>県名</th><th>店コード</th><th>届先名</th><th>住所</th><th class="r">ケース</th><th class="r">重量</th><th class="r">換算</th><th>指定時間</th><th>担当</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
}
function dlSheet() {
  const ar = false; const gs = unByRegion(dlGroups()); const os = S.cfg.owners.map(o => o.name); const R = v => Math.round(v * 100) / 100;
  const rows = [[`${delivTitle()}　${ar ? "地域ごとの届先" : "配車表（換算）"}`], ["荷主", "県名", "着日", "店コード", "届先名", "住所", "ケース", "重量", "換算", "指定時間", "担当"].concat(os.map(o => o + " 換算"), os.map(o => o + " 重量"))];
  gs.forEach(g => { g.rows.forEach(x => { const ks = Object.keys(x.by); rows.push([ks.join("・"), x.pref, (x.date || S.date).replace(/-/g, ""), ks.map(o => x.by[o].store).join("・"), origNames(x.dest).join("／"), x.addr, x.qty, R(x.kg), R(x.kz), x.tw, (ar ? x.who : g.who) || "未配車"].concat(os.map(o => x.by[o] ? R(x.by[o].kz) : ""), os.map(o => x.by[o] ? R(x.by[o].kg) : ""))); });
    const t = g.rows.reduce((a, x) => ({ q: a.q + x.qty, k: a.k + x.kg, z: a.z + x.kz }), { q: 0, k: 0, z: 0 });
    rows.push(["", "", "", "", `${g.rows.length}届先`, "", t.q, R(t.k), R(t.z), g.cap ? `最大 ${Math.round(g.cap)}（${Math.round(t.z / g.cap * 100)}%）` : "", g.who || (g.region ? "未配車　" + g.region : "未配車")]); rows.push([]); });
  return { name: "配車表（換算）", rows, cols: [12, 6, 9, 18, 32, 40, 7, 8, 8, 12, 12].concat(os.map(() => 9), os.map(() => 9)) };
}

/* 同じ車両の中で動かすとき：指を離した位置（横の並び）から何番目に入れるか */
function insIndex(lane, g) { const cards = [...lane.querySelectorAll(".lane-b .dcard[data-di]")].filter(c => c !== g.card);
  return cards.filter(c => { const r = c.getBoundingClientRect(); return g.y > r.bottom + 4 || (g.y >= r.top - 4 && r.left + r.width / 2 < g.x); }).length; }
function insMark(lane, g) { document.querySelectorAll(".dcard.ins-before,.dcard.ins-after").forEach(c => c.classList.remove("ins-before", "ins-after"));
  if (!lane || !g) return; const d = S.dels[g.di]; if (!d || lane.dataset.lane !== d.dec.who || !S.routes[d.dec.who]) return;
  const cards = [...lane.querySelectorAll(".lane-b .dcard[data-di]")].filter(c => c !== g.card); const ni = insIndex(lane, g);
  if (ni < cards.length) cards[ni].classList.add("ins-before"); else if (cards.length) cards[cards.length - 1].classList.add("ins-after"); }
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-mv],[data-act=ordReset]"); if (!b) return; e.stopPropagation();
  if (b.dataset.act === "ordReset") return resetOrder(b.dataset.who);
  const [di, dir] = b.dataset.mv.split(":").map(Number); const d = S.dels[di]; const r = d && S.routes[d.dec.who]; if (!r) return;
  const cur = r.order.map(i => S.dels[i].dest); const p = cur.indexOf(d.dest), q = p + dir; if (q < 0 || q >= cur.length) return;
  [cur[p], cur[q]] = [cur[q], cur[p]]; setOrder(d.dec.who, cur); }, true);

document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-ureg]"); if (!b) return; const g = document.getElementById("ureg-" + b.dataset.ureg), lb = document.getElementById("laneb-un");
  if (g && lb) lb.scrollTo({ left: lb.scrollLeft + g.getBoundingClientRect().left - lb.getBoundingClientRect().left - 4, behavior: "smooth" }); });

