/* ===== 配車結果の印刷（車両ごとの配車表・積込リスト・幹線・未配車・集計） ===== */
const PR = { open: false, parts: { lift: true, maker: true, route: true, load: true, detail: false, trunk: true, un: true, sum: true }, who: null };
const PR_PARTS = [["lift", "リフトマン用（1枚）：運転手ごとの行先をメーカー別に"], ["sum", "車両別集計"], ["maker", "メーカー別：店とドライバーの一覧（荷主ごとに1枚）"], ["route", "配車表（車両ごとの配送順・時刻・受領印欄）"], ["load", "積込リスト（車両ごとの商品合計）"], ["detail", "届先ごとの商品明細"], ["trunk", "幹線・路線・本社共配便の配車表（届先・指定時間・受領印）"], ["un", "未配車の届先"]];

function prTargets() {
  const own = ownVehicles().filter(v => S.routes[v.driver]).map(v => ({ who: v.driver, own: true, v }));
  const tw = new Set(); S.dels.forEach(d => { if (d.kind === "trunk") tw.add(d.dec.who); }); S.lines.forEach(l => { if (l.assign) tw.add(l.assign); });
  const tr = [...tw].filter(Boolean).sort((a, b) => (/本社|共配/.test(b) - /本社|共配/.test(a)) || a.localeCompare(b, "ja")).map(w => ({ who: w, own: false, v: vehByDriver(w) }));
  return own.concat(tr);
}
function printDialog() {
  if (!S.lines.length) return toast("この日の取込データがありません", true);
  const t = prTargets(); if (!PR.who) PR.who = Object.fromEntries(t.map(x => [x.who, true]));
  const ov = $("#prov") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "prov", className: "overlay" }));
  ov.hidden = false;
  ov.innerHTML = `<div class="dialog prdlg" role="dialog" aria-modal="true" aria-labelledby="prt"><h2 id="prt">${esc(delivTitle())}の配車を印刷</h2>
    <fieldset><legend>印刷するもの</legend>${PR_PARTS.map(([k, l]) => `<label class="ck"><input type="checkbox" data-prpart="${k}" ${PR.parts[k] ? "checked" : ""}> ${esc(l)}</label>`).join("")}</fieldset>
    <fieldset><legend>車両・幹線 <button class="x" data-act="prAll">すべて</button><button class="x" data-act="prNone">外す</button></legend><div class="prwho">${t.map(x => `<label class="ck"><input type="checkbox" data-prwho="${esc(x.who)}" ${PR.who[x.who] !== false ? "checked" : ""}> ${esc(x.who)}<small>${x.own ? "自社便" : "幹線"}</small></label>`).join("")}</div></fieldset>
    <p class="hint">「PDFで保存」で、A4縦・車両ごとに改ページしたPDFファイルを保存します（メールで送る・あとで印刷するとき）。「印刷」で印刷画面が開かないときも、PDFを開いて印刷できます。</p>
    <div class="btns"><button data-act="prClose">閉じる</button><button data-act="prSave">印刷用ファイルを保存</button><button data-act="prPdf">PDFで保存</button><button class="primary" data-act="prGo">印刷</button></div></div>`;
}
function prClose() { const ov = $("#prov"); if (ov) ov.hidden = true; }

const PR_CSS = `
@page{size:A4 portrait;margin:10mm 9mm}
.pr{font-family:"Hiragino Kaku Gothic ProN","Yu Gothic","Meiryo",sans-serif;color:#000;font-size:10pt;line-height:1.35}
.pr .pg{page-break-after:always;break-after:page}
.pr .pg:last-child{page-break-after:auto;break-after:auto}
.pr h1{font-size:15pt;margin:0 0 2mm}
.pr h2{font-size:11pt;margin:4mm 0 1.5mm;border-bottom:1.5px solid #000;padding-bottom:1mm}
.pr .hd{display:flex;justify-content:space-between;align-items:flex-end;gap:6mm;border-bottom:2px solid #000;padding-bottom:2mm;margin-bottom:2mm}
.pr .hd .who{font-size:17pt;font-weight:700}
.pr .hd .meta{font-size:9pt;text-align:right}
.pr .kv{display:flex;flex-wrap:wrap;gap:1mm 6mm;font-size:9.5pt;margin:1mm 0 2mm}
.pr .kv b{font-size:11pt}
.pr table{width:100%;border-collapse:collapse;font-size:9pt}
.pr th,.pr td{border:0.6pt solid #555;padding:1.2mm 1.4mm;vertical-align:top}
.pr th{background:#e8e8e8;font-weight:700;text-align:left;white-space:nowrap}
.pr thead{display:table-header-group}
.pr tr{page-break-inside:avoid;break-inside:avoid}
.pr .r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.pr .c{text-align:center}
.pr .no{font-size:12pt;font-weight:700;text-align:center;width:7mm}
.pr .sm{font-size:8pt;color:#333}
.pr .stamp{width:18mm}
.pr .tw{white-space:nowrap;font-weight:700}
.pr .tag{display:inline-block;border:0.6pt solid #000;border-radius:1mm;padding:0 1mm;margin-right:1mm;font-size:8pt}
.pr .ng{font-weight:700;text-decoration:underline}
.pr tfoot{display:table-row-group}
.pr tfoot td{font-weight:700;background:#f2f2f2}
.pr .nw{white-space:nowrap}
.pr .chk{width:8mm}
.pr .sub td{background:#f6f6f6;font-weight:700}
.pr .lt{font-size:8.5pt;table-layout:fixed;width:100%}.pr .lt td{overflow-wrap:anywhere;word-break:break-all}.pr .lt th.r,.pr .lt td.r{width:18mm}.pr .lt td.lt-tot b{font-size:10.5pt}.pr .lt td,.pr .lt th{padding:1mm 1.2mm}.pr .lt-who{width:24mm}.pr .lt-d{line-height:1.3}.pr .lt-q{color:#333;font-variant-numeric:tabular-nums}.pr .lt-sum{margin-top:1mm;border-top:0.5pt dotted #777;text-align:right;font-weight:700}.pr .lt tbody tr:nth-child(even) td{background:#f5f5f5}
.pr .zr{font-size:8pt}.pr .zr td,.pr .zr th{padding:0.8mm 1.2mm}.pr .zr .ih td{background:#ebebeb;font-weight:700}.pr .zr .tot td{border-top:1pt solid #000;font-weight:700}.pr .zr .b2{display:block;font-size:7pt;color:#333;min-height:8pt}.pr .zr .out{font-weight:700}.pr .zbox{border-collapse:collapse;margin-left:auto;font-size:8pt}.pr .zbox td{border:0.6pt solid #999;width:22mm;height:7mm;padding:0 1mm}.pr .zbox td:first-child{width:12mm}.pr .zmeta{font-size:9pt;line-height:1.6}
.pr .foot{margin-top:2mm;font-size:8.5pt;display:flex;justify-content:space-between}
`;
/* 印刷は名寄せせず、データ通りの店名を出す（配車は名寄せした1か所のまま） */
function origOf(dest, who) { const ls = S.lines.filter(l => l.dest === dest && (who === undefined || (l.assign || l.who || "") === who)); const by = new Map(); ls.forEach(l => { const k = l.destOrig || l.dest; by.set(k, (by.get(k) || 0) + l.qty); }); return [...by.entries()]; }
function destCell(dest, who) { const o = origOf(dest, who); if (o.length <= 1) return `<b>${esc(o.length ? o[0][0] : dest)}</b>`; return o.map(([n, q]) => `<div><b>${esc(n)}</b> <span class="sm">${N(q)}ｹｰｽ</span></div>`).join(""); }
function prHtml() {
  const P = PR.parts, sel = x => PR.who[x] !== false; const D = S.cfg.dispatch || {}; const fm = Solver.fmt;
  const out = []; const now = new Date(); const stampTxt = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")} 印刷`;
  const head = (who, sub) => `<div class="hd"><div><div class="sm">${esc(delivTitle())}</div><div class="who">${esc(who)}</div></div><div class="meta">${sub}<br>${esc(S.cfg.general.issuer || "")}　${stampTxt}</div></div>`;
  const addrOf = d => { const st = S.ix.dest[d.dest] || {}; const a = (d.addr || "").trim(); return a || (st.text && !/^位置:|^取込の住所：/.test(st.text) ? st.text : (st.text || "").replace(/^取込の住所：/, "")) || ((d.area || "") + (d.city || "")); };
  const owTxt = d => Object.keys(d.saiBy).join("・");
  const tags = d => (d.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join("") + (d.maxT != null ? `<span class="tag">${d.maxT}t以下</span>` : "");
  // 0. リフトマン用：1枚で「どの運転手が、どのメーカーの荷物を、どこへ」
  if (P.lift) { const ows = S.cfg.owners.map(o => o.name).filter(o => S.lines.some(l => l.owner === o));
    const tw = prTargets().filter(x => !x.own).map(x => x.who); const vo = {}; ownVehicles().forEach((v, i) => vo[v.driver] = i);
    const rank = w => !w ? 9e9 : vo[w] != null ? vo[w] : 1000 + Math.max(0, tw.indexOf(w));
    const cell = {}; S.lines.forEach(l => { const who = l.assign || l.who || ""; if (who && !sel(who)) return; const k = who + "\t" + l.owner; const m = cell[k] || (cell[k] = new Map()); const nk = l.destOrig || l.dest; const x = m.get(nk) || { dest: nk, qty: 0, kz: 0, seq: 999 };
      x.qty += l.qty; x.kz += KZ(l.sai); const r = S.routes[who]; const d = S.dels.find(z => z.dest === l.dest); if (r && d) { const n = r.order.indexOf(d.i); if (n >= 0) x.seq = n + 1; } m.set(nk, x); });
    const whos = [...new Set(Object.keys(cell).map(k => k.split("\t")[0]))].sort((a, b) => rank(a) - rank(b));
    const short = n => baseDest(n).replace(/株式会社|（株）|\(株\)|㈱|有限会社|（有）/g, "").replace(/\s+/g, " ").trim();
    out.push(`<section class="pg fit1 lift">${head("リフトマン用　運転手の行先", `メーカー別・${whos.length}台`)}
      <table class="lt"><thead><tr><th class="lt-who">運転手</th>${ows.map(o => `<th>${esc(o)}</th>`).join("")}<th class="r lt-tot">合計</th></tr></thead><tbody>
      ${whos.map(w => { const v = vehByDriver(w); let tq = 0, tz = 0;
        const cols = ows.map(o => { const m = cell[w + "\t" + o]; if (!m) return "<td></td>"; const xs = [...m.values()].sort((a, b) => a.seq - b.seq || a.dest.localeCompare(b.dest, "ja")); const q = xs.reduce((a, x) => a + x.qty, 0), z = xs.reduce((a, x) => a + x.kz, 0); tq += q; tz += z;
          return `<td>${xs.map(x => `<div class="lt-d">${x.seq < 999 ? `<b>${x.seq}</b> ` : "・"}${esc(short(x.dest))} <span class="lt-q">${N(x.qty)}</span></div>`).join("")}<div class="lt-sum">${N(q)}ｹｰｽ・${N(z, 1)}換算</div></td>`; }).join("");
        const cap = v && isOwnVeh(v) && !isFreeVeh(v) ? KZ(vehCap(v)) : 0;
        return `<tr><td class="lt-who"><b>${esc(w || "未配車")}</b><div class="sm">${v ? esc((v.type || "") + (v.car ? "・" + v.car : "")) : w ? "幹線・路線" : ""}</div></td>${cols}<td class="r lt-tot"><b>${N(tz, 1)}</b><div class="sm">換算${cap ? ` / ${N(cap, 0)}` : ""}</div>${cap ? `<div class="sm">${N(tz / cap * 100, 0)}%</div>` : ""}<div class="sm">${N(tq)}ｹｰｽ</div></td></tr>`; }).join("")}
      </tbody></table><div class="foot"><span>数字＝配送順、右の数字＝ケース。右端＝車両ごとの換算合計（自社便は最大換算と積載率）</span><span>確認：＿＿＿＿＿＿</span></div></section>`); }
  // 1. 集計
  if (P.sum) { const { list, ows } = vehSummary(); const L = list.filter(r => !r.who || sel(r.who));
    out.push(`<section class="pg">${head("配車 集計", `届先 ${N(S.dels.length)}件・${N(KZ(S.dels.reduce((a, d) => a + d.sai, 0)), 1)}換算`)}
      <table><thead><tr><th>車両／幹線</th><th>車種・運送会社</th><th class="r">届先</th><th class="r">ケース</th>${ows.map(o => `<th class="r">${esc(o)}</th>`).join("")}<th class="r">換算</th><th class="r">最大換算</th><th class="r">積載率</th><th class="r">重量kg</th><th>出発→帰着</th></tr></thead><tbody>
      ${L.map(r => { const cap = r.own && !isFreeVeh(r.v) ? vehCap(r.v) : 0; const rt = S.routes[r.who]; return `<tr><td><b>${esc(r.who || "未配車")}</b></td><td class="sm">${r.v ? esc(r.v.type + "・" + (r.v.company || "")) : r.who ? "幹線・路線" : ""}</td><td class="r">${r.dests.size}</td><td class="r">${N(r.qty)}</td>${ows.map(o => `<td class="r">${r.by[o] ? N(r.by[o]) : ""}</td>`).join("")}<td class="r">${N(KZ(r.sai), 1)}</td><td class="r">${cap ? N(KZ(cap), 1) : ""}</td><td class="r">${cap ? N(r.sai / cap * 100, 0) + "%" : ""}</td><td class="r">${N(r.kg)}</td><td class="sm">${rt ? `${esc(D.start || "")}→${fm(rt.ev.end)}・${N(rt.ev.dist, 0)}km` : ""}</td></tr>`; }).join("")}
      </tbody></table></section>`); }
  // 1b. メーカー（荷主）別：届先と行くドライバー
  if (P.maker) { const vo = {}; ownVehicles().forEach((v, i) => vo[v.driver] = i); const tw = prTargets().map(x => x.who);
    const rank = w => !w ? 9e9 : vo[w] != null ? vo[w] : 1000 + Math.max(0, tw.indexOf(w));
    S.cfg.owners.forEach(o => { const L = S.lines.filter(l => l.owner === o.name); if (!L.length) return;
      const m = new Map(); L.forEach(l => { const who = l.assign || l.who || ""; const k = who + "|" + (l.destOrig || l.dest); const x = m.get(k) || { who, dest: l.destOrig || l.dest, key: l.dest, store: l.store, area: l.area, city: l.city, qty: 0, sai: 0, kg: 0 }; x.qty += l.qty; x.sai += l.sai; x.kg += l.weight; m.set(k, x); });
      const rows = [...m.values()].filter(x => !x.who || sel(x.who)).map(x => { const d = S.dels.find(z => z.dest === x.key); const r = S.routes[x.who]; const n = r && d ? r.order.indexOf(d.i) : -1; const w = n >= 0 ? r.ev.rows[n] : null;
        return { ...x, d, seq: n >= 0 ? n + 1 : "", arr: w ? fm(w.arrive) : "", own: !!r, by: d && d.dec ? d.dec.by : "" }; })
        .sort((a, b) => rank(a.who) - rank(b.who) || (a.seq || 999) - (b.seq || 999) || a.dest.localeCompare(b.dest, "ja"));
      if (!rows.length) return;
      const byW = []; rows.forEach(x => { const g = byW[byW.length - 1]; if (g && g.who === x.who) g.rows.push(x); else byW.push({ who: x.who, rows: [x] }); });
      const tq = rows.reduce((a, x) => a + x.qty, 0), ts = rows.reduce((a, x) => a + x.sai, 0);
      out.push(`<section class="pg">${head(o.name + "　届先と担当", `届先 ${rows.length}件・${N(tq)}ケース・${N(KZ(ts), 1)}換算`)}
        <table><thead><tr><th class="no">順</th><th>届先</th><th>地域</th><th class="r">ケース</th><th class="r">換算</th></tr></thead><tbody>
        ${byW.map(g => { const v = vehByDriver(g.who); const gq = g.rows.reduce((a, x) => a + x.qty, 0), gs = g.rows.reduce((a, x) => a + x.sai, 0);
          return `<tr class="sub"><td colspan="3">${esc(g.who || "未配車")}<span class="sm">　${v ? esc((v.type || "") + "・" + (v.company || "")) : g.who ? "幹線・路線" : ""}　${g.rows.length}件</span></td><td class="r">${N(gq)}</td><td class="r">${N(KZ(gs), 1)}</td></tr>`
            + g.rows.map(x => `<tr><td class="no">${x.seq}</td><td><b>${esc(x.dest)}</b></td><td class="sm nw">${esc((x.area || "") + " " + String(x.city || "").replace(/^.+?郡/, ""))}</td><td class="r">${N(x.qty)}</td><td class="r">${N(KZ(x.sai), 1)}</td></tr>`).join(""); }).join("")}
        </tbody><tfoot><tr><td colspan="3">合計 ${rows.length}件</td><td class="r">${N(tq)}</td><td class="r">${N(KZ(ts), 1)}</td></tr></tfoot></table></section>`); }); }
  // 2. 自社便：配車表・積込リスト・明細
  ownVehicles().forEach(v => { const r = S.routes[v.driver]; if (!r || !sel(v.driver)) return; const e = r.ev, cap = isFreeVeh(v) ? 0 : vehCap(v), kg = isFreeVeh(v) ? 0 : vehKg(v);
    const ds = r.order.map(i => S.dels[i]); const qty = ds.reduce((a, d) => a + d.qty, 0), sai = ds.reduce((a, d) => a + d.sai, 0), w = ds.reduce((a, d) => a + d.weight, 0);
    const sub = `${esc(v.type || "")}・車番 ${esc(String(v.car ?? ""))}・${esc(v.company || "")}`;
    const kv = `<div class="kv"><span>届先 <b>${ds.length}</b>件</span><span>ケース <b>${N(qty)}</b></span><span>換算 <b>${N(KZ(sai), 1)}</b>${cap ? ` / ${N(KZ(cap), 1)}（${N(sai / cap * 100, 0)}%）` : ""}</span><span>重量 <b>${N(w)}</b>kg${kg ? ` / ${N(kg)}` : ""}</span><span>出発 <b>${esc(D.start || "")}</b> → 帰着予定 <b>${fm(e.end)}</b></span><span>走行 約${N(e.dist, 0)}km</span></div>`;
    if (P.route) out.push(`<section class="pg">${head(v.driver, sub)}${kv}<h2>配送順</h2>
      <table><thead><tr><th class="no">順</th><th>届先・住所</th><th>指定時間</th><th class="r">到着予定</th><th class="r">ケース</th><th class="r">換算</th><th class="r">重量kg</th><th>荷主・備考</th><th class="stamp c">受領印</th></tr></thead><tbody>
      ${e.rows.map((x, n) => { const d = S.dels[x.s]; const tw = d.ws != null || d.we != null ? `${fm(d.ws)}〜${fm(d.we)}` : "";
        return `<tr><td class="no">${n + 1}</td><td>${destCell(d.dest)}<div class="sm">${esc(addrOf(d))}</div></td><td class="tw">${esc(tw)}</td><td class="r">${fm(x.arrive)}${x.wait > 1 ? `<div class="sm">待ち${Math.round(x.wait)}分</div>` : ""}</td><td class="r">${N(d.qty)}</td><td class="r">${N(KZ(d.sai), 1)}</td><td class="r">${N(d.weight)}</td><td class="sm">${esc(owTxt(d))}${tags(d) ? "<br>" + tags(d) : ""}${d.note ? `<br>${esc(d.note).slice(0, 60)}` : ""}</td><td class="stamp"></td></tr>`; }).join("")}
      </tbody><tfoot><tr><td></td><td>合計 ${ds.length}件</td><td></td><td class="r">帰着 ${fm(e.end)}</td><td class="r">${N(qty)}</td><td class="r">${N(KZ(sai), 1)}</td><td class="r">${N(w)}</td><td></td><td></td></tr></tfoot></table>
      <div class="foot"><span>出発確認：＿＿＿＿＿　帰着確認：＿＿＿＿＿</span><span>運転者：＿＿＿＿＿＿＿＿</span></div></section>`);
    if (P.load || P.detail) out.push(prLoad(v.driver, head(v.driver + "　積込", sub), P));
  });
  // 3. 幹線・路線
  if (P.trunk) prTargets().filter(x => !x.own && sel(x.who)).forEach(x => { const gs = loadList(x.who); if (!gs.length) return;
    const t = gs.reduce((a, g) => { g.lines.forEach(l => { a.q += l.qty; a.s += l.sai; a.k += l.weight; }); return a; }, { q: 0, s: 0, k: 0 });
    out.push(`<section class="pg">${head(x.who, `幹線・路線${x.v ? "・" + esc(x.v.company || "") : ""}`)}<div class="kv"><span>届先 <b>${gs.length}</b>件</span><span>ケース <b>${N(t.q)}</b></span><span>換算 <b>${N(KZ(t.s), 1)}</b></span><span>重量 <b>${N(t.k)}</b>kg</span></div>
      <table><thead><tr><th class="no">No</th><th>届先・住所</th><th>指定時間</th><th class="r">ケース</th><th class="r">換算</th><th class="r">重量kg</th><th>荷主・備考</th><th class="stamp c">受領印</th></tr></thead><tbody>
      ${gs.map(g => { const d = S.dels.find(z => z.dest === g.dest); const q = g.lines.reduce((a, l) => a + l.qty, 0), s = g.lines.reduce((a, l) => a + l.sai, 0), k = g.lines.reduce((a, l) => a + l.weight, 0);
        const tw = d && (d.ws != null || d.we != null) ? `${fm(d.ws)}〜${fm(d.we)}` : "";
        return `<tr><td class="no">${g.n}</td><td>${destCell(g.dest, x.who)}<div class="sm">${esc(d ? addrOf(d) : (g.lines[0].area || "") + (g.lines[0].city || ""))}</div></td><td class="tw">${esc(tw)}</td><td class="r">${N(q)}</td><td class="r">${N(KZ(s), 1)}</td><td class="r">${N(k)}</td><td class="sm">${esc([...new Set(g.lines.map(l => l.owner))].join("・"))}${d && tags(d) ? "<br>" + tags(d) : ""}${d && d.note ? `<br>${esc(d.note).slice(0, 60)}` : ""}</td><td class="stamp"></td></tr>`; }).join("")}
      </tbody><tfoot><tr><td></td><td>合計 ${gs.length}件</td><td></td><td class="r">${N(t.q)}</td><td class="r">${N(KZ(t.s), 1)}</td><td class="r">${N(t.k)}</td><td></td><td></td></tr></tfoot></table>
      <div class="foot"><span>出発確認：＿＿＿＿＿　帰着確認：＿＿＿＿＿</span><span>運転者：＿＿＿＿＿＿＿＿</span></div>${P.load || P.detail ? prLoadBody(x.who, P) : ""}</section>`); });
  // 4. 未配車
  if (P.un) { const un = S.dels.filter(d => !d.dec.who); if (un.length) out.push(`<section class="pg">${head("未配車", `${un.length}件・${N(KZ(un.reduce((a, d) => a + d.sai, 0)), 1)}換算`)}
    <table><thead><tr><th class="no">No</th><th>届先・住所</th><th>指定時間</th><th class="r">ケース</th><th class="r">換算</th><th class="r">重量kg</th><th>荷主・理由</th></tr></thead><tbody>
    ${un.map((d, n) => `<tr><td class="no">${n + 1}</td><td>${destCell(d.dest, "")}<div class="sm">${esc(addrOf(d))}</div></td><td class="tw">${d.ws != null || d.we != null ? `${fm(d.ws)}〜${fm(d.we)}` : ""}</td><td class="r">${N(d.qty)}</td><td class="r">${N(KZ(d.sai), 1)}</td><td class="r">${N(d.weight)}</td><td class="sm">${esc(owTxt(d))}${d.dec.note ? `<br>${esc(d.dec.note)}` : ""}</td></tr>`).join("")}
    </tbody></table></section>`); }
  return out.join("");
}
/* 積込：商品ごとの合計（同じ荷主・商品をまとめる）と、届先ごとの明細 */
function prLoadBody(who, P) {
  const gs = loadList(who); let h = "";
  if (P.load) { const m = new Map(); gs.forEach(g => g.lines.forEach(l => { const k = l.owner + "|" + (l.total ? "(合計)" + (l.destOrig || g.dest) : l.item); const x = m.get(k) || { owner: l.owner, item: l.total ? "" : l.item, name: l.total ? `${l.destOrig || g.dest}（店舗合計）` : l.itemName, unit: l.unit, qty: 0, sai: 0, kg: 0, n: 0 }; x.qty += l.qty; x.sai += l.sai; x.kg += l.weight; x.n++; m.set(k, x); }));
    const rows = [...m.values()].sort((a, b) => a.owner.localeCompare(b.owner, "ja") || String(a.item).localeCompare(String(b.item)));
    h += `<h2>積込リスト（商品別の合計）</h2><table><thead><tr><th>荷主</th><th>商品CD</th><th>商品名</th><th class="r">数量</th><th>単位</th><th class="r">換算</th><th class="r">重量kg</th><th class="chk c">確認</th></tr></thead><tbody>
      ${rows.map(x => `<tr><td class="sm">${esc(x.owner)}</td><td class="sm">${esc(x.item)}</td><td>${esc(x.name)}</td><td class="r"><b>${N(x.qty)}</b></td><td class="sm">${esc(x.unit || "")}</td><td class="r">${N(KZ(x.sai), 1)}</td><td class="r">${N(x.kg)}</td><td class="chk"></td></tr>`).join("")}
      </tbody><tfoot><tr><td colspan="3">合計 ${rows.length}品目</td><td class="r">${N(rows.reduce((a, x) => a + x.qty, 0))}</td><td></td><td class="r">${N(KZ(rows.reduce((a, x) => a + x.sai, 0)), 1)}</td><td class="r">${N(rows.reduce((a, x) => a + x.kg, 0))}</td><td></td></tr></tfoot></table>`; }
  if (P.detail) h += `<h2>届先ごとの商品明細（積む順は配送順の逆）</h2><table><thead><tr><th class="no">順</th><th>荷主</th><th>商品CD</th><th>商品名</th><th class="r">数量</th><th class="r">換算</th><th class="chk c">確認</th></tr></thead><tbody>
    ${gs.map(g => `<tr class="sub"><td class="no">${g.n}</td><td colspan="6">${esc([...new Set(g.lines.map(l => l.destOrig || l.dest))].join("／"))}</td></tr>` + g.lines.map(l => `<tr><td></td><td class="sm">${esc(l.owner)}</td><td class="sm">${esc(l.total ? "" : l.item)}</td><td>${esc(l.itemName)}</td><td class="r">${N(l.qty)}${l.unit ? `<span class="sm">${esc(l.unit)}</span>` : ""}</td><td class="r">${N(KZ(l.sai), 1)}</td><td class="chk"></td></tr>`).join("")).join("")}
    </tbody></table>`;
  return h;
}
function prLoad(who, head, P) { return `<section class="pg">${head}${prLoadBody(who, P)}</section>`; }

function prDoc() { return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>配車表 ${S.date}</title><style>body{margin:0;background:#fff}${PR_CSS}@media screen{.pr{max-width:200mm;margin:8mm auto;padding:0 6mm}.pr .pg{border-bottom:2px dashed #aaa;padding-bottom:6mm;margin-bottom:6mm}}</style></head><body><div class="pr">${prHtml()}</div><script>setTimeout(function(){try{window.print()}catch(e){}},400)<\/script></body></html>`; }
function prGo() {
  const html = prHtml(); if (!html) return toast("印刷するものがありません（車両・項目の選択を確認してください）", true);
  let area = $("#printArea"); if (!area) { area = document.createElement("div"); area.id = "printArea"; document.body.appendChild(area); }
  area.innerHTML = `<style>${PR_CSS}</style><div class="pr">${html}</div>`;
  document.body.classList.add("printing");
  let opened = false; const mark = () => { opened = true; };
  const done = () => { document.body.classList.remove("printing"); area.innerHTML = ""; removeEventListener("afterprint", done); removeEventListener("beforeprint", mark); };
  addEventListener("beforeprint", mark); addEventListener("afterprint", done);
  setTimeout(() => { let ok = true; try { window.print(); } catch (e) { ok = false; }
    // この画面では印刷が止められていることがある：印刷画面が開かなければPDFにして保存する
    setTimeout(() => { if (!opened || !ok) { done(); toast("この画面からは印刷画面を開けないため、PDFを作って保存します。保存したPDFを開いて印刷してください"); prPdf(); } else { prClose(); if (document.body.classList.contains("printing")) done(); } }, 700); }, 60);
}
async function prSave() {
  if (!prHtml()) return toast("印刷するものがありません", true);
  if (!S.dl) return toast("この画面ではファイルを保存できません", true);
  try { await S.dl.save({ filename: `配車表_${S.date}.html`, data: new TextEncoder().encode(prDoc()) }); toast("保存しました。開くと印刷画面が出ます"); } catch (e) { if (e && e.code !== "declined") toast("保存できませんでした", true); }
}
document.addEventListener("change", e => {
  const el = e.target; if (el.dataset.prpart) { PR.parts[el.dataset.prpart] = el.checked; return; }
  if (el.dataset.prwho !== undefined) { PR.who[el.dataset.prwho] = el.checked; }
});
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act;
  if (a === "print") printDialog(); else if (a === "prClose") prClose(); else if (a === "prGo") prGo(); else if (a === "prSave") prSave(); else if (a === "prPdf") prPdf();
  else if (a === "prAll" || a === "prNone") { e.preventDefault(); prTargets().forEach(x => PR.who[x.who] = a === "prAll"); printDialog(); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("#prov") && !$("#prov").hidden) prClose(); });

/* ===== 配車画面から車両を追加（車両マスタに足す） ===== */
function addVehDialog() {
  const ov = $("#avov") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "avov", className: "overlay" }));
  const types = (S.cfg.vtypes || []).map(t => t.type).filter(Boolean);
  ov.hidden = false;
  ov.innerHTML = `<div class="dialog prdlg" role="dialog" aria-modal="true" aria-labelledby="avt"><h2 id="avt">車両を追加</h2>
    <div class="form avform">
      <label>ドライバー／車両名<input id="av-driver" placeholder="例 8ｔＥ、佐藤" autocomplete="off"></label>
      <label>車種<select id="av-type">${types.map(t => `<option${t === "4t" ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
      <label>運送会社<input id="av-company" placeholder="例 ラック、○○運送"></label>
      <label>車番<input id="av-car" placeholder="任意"></label>
      <label>最大換算（空欄＝車種表の値）<input id="av-maxKz" class="num" inputmode="decimal"></label>
      <label class="ck"><input type="checkbox" id="av-use"> 「残りを自動配車」でも使う</label>
    </div>
    <p class="hint">車両マスタに追加され、事務所のほかの人の画面にも出ます。車種を「幹線」「路線」にすると幹線便として扱います。チェックを外したままだと自動配車では使わず、一覧の担当やボードで手で入れたときだけ使います。</p>
    <div class="btns"><button data-act="avClose">閉じる</button><button class="primary" data-act="avSave">追加する</button></div></div>`;
  setTimeout(() => { const i = $("#av-driver"); if (i) i.focus(); }, 30);
}
async function addVehSave() {
  const g = id => ($("#" + id) || {}).value || ""; const name = g("av-driver").trim();
  if (!name) return toast("ドライバー／車両名を入れてください", true);
  if ((S.cfg.vehicles || []).some(v => String(v.driver).trim() === name)) return toast(`「${name}」は車両マスタにもうあります`, true);
  const v = { car: g("av-car").trim(), type: g("av-type"), company: g("av-company").trim(), driver: name, maxKz: Engine.num(g("av-maxKz")) || "", maxSai: "", note: `${todayIso()} 配車画面で追加`, trunkNo: "", use: !!($("#av-use") || {}).checked };
  try { busy(true, "車両を追加中"); S.cfg.vehicles = (S.cfg.vehicles || []).concat([v]); await saveConfig(); buildIx(); recompute(); $("#avov").hidden = true; render(); toast(`${name}（${v.type}）を追加しました`); }
  catch (e) { S.cfg.vehicles = S.cfg.vehicles.filter(x => x !== v); toast(dbErr(e), true); } finally { busy(false); }
}
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act;
  if (a === "addVeh") addVehDialog(); else if (a === "avClose") $("#avov").hidden = true; else if (a === "avSave") addVehSave(); });
document.addEventListener("keydown", e => { const ov = $("#avov"); if (!ov || ov.hidden) return; if (e.key === "Escape") ov.hidden = true; else if (e.key === "Enter" && e.target.closest && e.target.closest(".avform") && e.target.tagName === "INPUT" && e.target.type !== "checkbox") addVehSave(); });

/* ===== PDFで保存（html2pdf：画面の印刷レイアウトをそのままA4のPDFに） ===== */
let pdfLib = null;
function loadPdfLib() {
  if (window.html2pdf) return Promise.resolve(window.html2pdf);
  if (pdfLib) return pdfLib;
  pdfLib = new Promise((ok, ng) => { const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
    sc.onload = () => window.html2pdf ? ok(window.html2pdf) : ng(new Error("PDFの部品を読み込めませんでした")); sc.onerror = () => { pdfLib = null; ng(new Error("PDFの部品を読み込めませんでした")); }; document.head.appendChild(sc); });
  return pdfLib;
}
async function prPdf(opt) {
  opt = opt || {}; const html = opt.html || prHtml(); if (!html) return toast("印刷するものがありません（車両・項目の選択を確認してください）", true);
  if (!S.dl) return toast("この画面ではファイルを保存できません", true);
  const WMM = 230, WPX = Math.round(WMM / 25.4 * 96);   // 広めの幅で組んで、A4（左右12mm余白）に縮めて貼る → 右端・左端が切れない
  const host = document.createElement("div"); host.style.cssText = `position:fixed;left:-20000px;top:0;width:${WPX}px;background:#fff;color:#000`;
  host.innerHTML = `<style>${PR_CSS}.pr .pg{page-break-after:auto;break-after:auto;margin:0;padding:0 0 4px}</style><div class="pr">${html}</div>`;
  document.body.appendChild(host); let restoreScroll = null;
  try {
    busy(true, "PDFを作成中");
    // 画面を下へスクロールしたまま画像にすると、その分だけ中身が下にずれて下が切れるので、いったん一番上へ戻す
    const sx = window.scrollX, sy = window.scrollY; const scs = [...document.querySelectorAll("*")].filter(e => e.scrollTop || e.scrollLeft).map(e => [e, e.scrollLeft, e.scrollTop]);
    window.scrollTo(0, 0); scs.forEach(([e]) => { e.scrollTop = 0; e.scrollLeft = 0; }); restoreScroll = () => { scs.forEach(([e, l, t]) => { e.scrollLeft = l; e.scrollTop = t; }); window.scrollTo(sx, sy); };
    const h2p = await loadPdfLib();
    const pdf = await h2p().set({ margin: 0, jsPDF: { unit: "mm", format: "a4", orientation: "portrait", compress: true } }).from("<div></div>").toPdf().get("pdf");   // 白紙1ページのA4（ここに貼っていく）
    const M = 10, PW = 210 - 2 * M, PH = 297 - 2 * M; let first = true;
    const secs = [...host.querySelectorAll(".pr > .pg")];
    // 長い表を1枚の大きな画像にすると、ブラウザの画像サイズの上限（iPad・スマホなど）で右や下が切れるので、
    // 1ページ分ずつ（その範囲の行だけ残した複製を）画像にして貼る
    const blocksOf = root => { const out = []; const walk = el => [...el.children].forEach(c => { if (/^(STYLE|COLGROUP|COL|CAPTION)$/.test(c.tagName)) return; if (c.tagName === "TR") out.push(c); else if (!c.matches(".hd, .zbox, .foot") && c.querySelector("tr")) walk(c); else out.push(c); }); walk(root); return out; };
    const shot = async (node, cw) => { const RW = cw + 48; const wrap = document.createElement("div"); wrap.style.cssText = `width:${RW}px;background:#fff`;
      wrap.innerHTML = `<style>${PR_CSS}</style><div class="pr" style="background:#fff;width:${cw}px"></div>`; wrap.lastElementChild.appendChild(node);
      const canvas = await h2p().set({ margin: 0, html2canvas: { scale: 2, backgroundColor: "#ffffff", logging: false, scrollX: 0, scrollY: 0 }, jsPDF: { unit: "mm", format: [RW * 25.4 / 96, 400], orientation: "portrait" } }).from(wrap).toCanvas().get("canvas");
      return { canvas, RW, k: canvas.width / RW }; };
    for (const sec of secs) {
      const sr = sec.getBoundingClientRect(); const top = sr.top;
      // 実際に組んだ幅（はみ出しを含む）を測り、右に余白を足して用紙幅に縮める → どの環境でも右が切れない
      let cw = WPX; sec.querySelectorAll("*").forEach(e => { const r = e.getBoundingClientRect(); if (r.width) cw = Math.max(cw, Math.ceil(r.right - sr.left)); });
      const s = PW / (cw + 48), pagePx = PH / s;
      if (sec.classList.contains("fit1")) {   // リフトマン用：必ず1枚に収める（長いときは縮小）
        const { canvas, k } = await shot(sec.cloneNode(true), cw); const HH = canvas.height / k;
        const sc = Math.min(1, pagePx / HH); if (!first) pdf.addPage(); first = false;
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", M, M, PW * sc, HH * s * sc); continue;
      }
      // 行（tr）と、表の外の見出しなどを「ブロック」にして、ページに入る分ずつに分ける。表の見出し行（thead）は毎ページ付ける
      const blocks = blocksOf(sec).map((el, i) => { const r = el.getBoundingClientRect(); return { i, el, t: r.top - top, b: r.bottom - top, head: !!el.closest("thead") }; });
      const headH = blocks.filter(x => x.head).reduce((a, x) => Math.max(a, x.b - x.t), 0);
      const pages = []; let cur = [], start = null;
      blocks.forEach(x => { if (x.head && cur.length && start !== null) { /* 2つめ以降の表の見出し */ }
        if (start === null) start = x.t;
        const lim = pagePx - (pages.length && !x.head ? headH : 0) - 6;
        if (cur.length && x.b - start > lim) { pages.push(cur); cur = []; start = x.t; }
        cur.push(x.i); });
      if (cur.length) pages.push(cur);
      for (const pg of pages) {
        const keep = new Set(pg); const cl = sec.cloneNode(true); const cb = blocksOf(cl);
        blocks.forEach(x => { if (!keep.has(x.i) && !(x.head && pg.some(i => blocks[i].el.closest("table") === x.el.closest("table")))) cb[x.i].remove(); });
        cl.querySelectorAll("table").forEach(t => { if (!t.querySelector("tbody tr, tfoot tr")) t.remove(); });
        const { canvas, k } = await shot(cl, cw); const HH = canvas.height / k;
        const h = Math.min(PH, HH * s);
        if (!first) pdf.addPage(); first = false;
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.88), "JPEG", M, M, PW, h);
      }
    }
    const buf = pdf.output("arraybuffer");
    prClose();
    await S.dl.save({ filename: opt.name || `配車表_配送${S.date.replace(/-/g, "")}.pdf`, data: new Uint8Array(buf) });
    toast("PDFを保存しました");
  } catch (e) { if (!(e && e.code === "declined")) toast(e.message || "PDFを作れませんでした", true); } finally { host.remove(); busy(false); if (restoreScroll) try { restoreScroll(); } catch (e) {} }
}

