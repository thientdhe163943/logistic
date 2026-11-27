/* ===== 操作 ===== */
async function goTab(t) {
  S.tab = t; render();
  if (["actual", "inv", "bill"].includes(t)) { try { await loadMonth(S.month); } catch (e) { toast(dbErr(e), true); } if (S.tab === t) render(); }
}
document.addEventListener("click", async e => {
  const b = e.target.closest("button, [data-go]"); if (!b || b.disabled) return;
  if (b.dataset.tab) return goTab(b.dataset.tab);
  if (b.dataset.go) return goTab(b.dataset.go);
  if (b.dataset.mapwho !== undefined) { mapWho = b.dataset.mapwho; if (S.tab === "dispatch") { drawMap(); if (b.dataset.scrollmap) $("#map").scrollIntoView({ behavior: "smooth", block: "center" }); } return; }
  if (b.dataset.lsub) { lsub = b.dataset.lsub; return render(); }
  if (b.dataset.actview) { actView = b.dataset.actview; return render(); }
  if (b.dataset.loadwho) { loadWho = b.dataset.loadwho; return render(); }
  if (b.dataset.invowner) { invOwner = b.dataset.invowner; return render(); }
  if (b.dataset.billowner) { billOwner = b.dataset.billowner; return render(); }
  if (b.dataset.mtab) { if (S.dirty && !await ask("保存していない変更があります。破棄して移動しますか？", "破棄して移動")) return; startEdit(b.dataset.mtab); return render(); }
  if (b.dataset.reset !== undefined) { const d = S.dels[+b.dataset.reset]; if (d) setAssign(d.dest, "__rule"); return; }
  if (b.id === "askOk") return askDone(true);
  if (b.id === "askNo") return askDone(false);
  if (b.dataset.dview) { S.dview = b.dataset.dview; return render(); }
  const a = b.dataset.act; if (!a) return;
  if (a === "zaiAfter") return zaiAfterPdf();
  if (a === "xlsDlist") return saveXlsx(`配車表_換算_${S.date}.xlsx`, [dlSheet()]);
  if (["inAdd", "inDel", "inSuggest", "inSave", "seReset", "seSave", "genLocs", "lcDel", "lcReset", "lcSave", "xlsPick", "xlsStock"].includes(a)) return locAction(a, b);
  if (a === "auto") return autoDispatch();
  if (a === "toggleTrunk") { S.showTrunk = !S.showTrunk; return render(); }
  if (a === "clearManual") { if (!await ask("手で動かした届先を、すべて元の決まり方（固定・幹線一括・自動）に戻しますか？", "戻す")) return; S.day.assign = (S.day.assign || []).filter(x => !x[2]); recompute(); render(); await saveDay(); return toast("手で動かした分を戻しました。必要なら「残りを自動配車」を押してください"); }
  if (a === "confirm") return confirmDay();
  if (a === "unconfirm") return unconfirmDay();
  if (a === "clearOwner") { if (await ask(`${b.dataset.owner}の取込を取り消しますか？`, "取り消す")) clearOwner(b.dataset.owner); return; }
  if (a === "xlsLoad") return saveXlsx(`積込明細_${S.date}_${loadWho === "__un" ? "未配車" : loadWho}.xlsx`, [loadSheet(loadWho === "__un" ? "" : loadWho)]);
  if (a === "xlsLoadAll") { const ws = [...new Set(S.lines.map(l => l.who))].filter(Boolean); return saveXlsx(`積込明細_${S.date}.xlsx`, [vehSummarySheet()].concat(ws.map(loadSheet), S.dels.some(d => !d.dec.who) ? [loadSheet("")] : [])); }
  if (a === "xlsVehMonth") { const { list, ows, days } = vehMonth();
    const s1 = { name: "車両別売上", cols: [14, 16, 7, 8, 9, 9, 9].concat(ows.map(() => 11), [12, 10]), rows: [["車両／幹線", "車種・運送会社", "稼働日", "延べ届先", "ケース", "最大才数", "才数", "平均積載率", "重量kg"].concat(ows.map(o => o + "配送料"), ["売上（配送料）", "1日平均"])].concat(list.map(x => [x.who || "未配車", x.v ? x.v.type + "・" + x.v.company : x.who ? "幹線・路線" : "", x.days.size, x.stops.size, x.qty, x.own ? Math.round(vehCap(x.v) * 10) / 10 : "", Math.round(x.sai), x.own && x.days.size ? Math.round(x.sai / (vehCap(x.v) * x.days.size) * 1000) / 10 + "%" : "", Math.round(x.kg)].concat(ows.map(o => Math.round(x.feeBy[o] || 0)), [Math.round(x.fee), x.days.size ? Math.round(x.fee / x.days.size) : 0]))) };
    const s2 = { name: "日別×車両", rows: [["日付"].concat(list.map(x => x.who || "未配車"), ["合計"])].concat(days.map(d => [d].concat(list.map(x => Math.round(x.byDay[d] || 0)), [Math.round(list.reduce((a, x) => a + (x.byDay[d] || 0), 0))]))) };
    return saveXlsx(`車両別売上_${S.month}.xlsx`, [s1, s2]); }
  if (a === "xlsActual") { const rows = [["出荷日", "荷主"].concat(["届先名", "地域", "店舗CD", "商品CD", "商品名", "単位", "数量", "才数/単位", "合計才数", "換算", "ランク", "重量kg", "配送料", "車番", "ドライバー"])];
    actualRows().sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0).forEach(r => rows.push([r.date, r.owner].concat(ACTF.map(k => r[k])))); return saveXlsx(`出荷実績_${S.month}.xlsx`, [{ name: "出荷実績", rows }]); }
  if (a === "xlsBill") { const B = billCalc(); const head = ["荷主", "保管方式", "保管数量", "単位", "保管料", "入庫ｹｰｽ", "入庫料", "出庫ｹｰｽ", "出庫料", "出荷才数", "配送料", "固定費", "幹線台数", "幹線料", "その他", "小計", "消費税", "請求合計"];
    const sheets = [{ name: "請求明細", rows: [head].concat(B.map(x => [x.o.name, x.mode, x.qty, x.unit, x.storeFee, x.inQty, x.inFee, x.outQty, x.outFee, Math.round(x.sai), x.deliv, x.fixed, x.trunkN, x.trunk, x.other, x.sub, x.tax, x.total])) }];
    const [y, m] = S.month.split("-");
    B.forEach(x => sheets.push({ name: "請求書_" + x.o.name, cols: [16, 10, 10, 10, 14, 26], rows: [["請　求　書"], [], [(x.o.billTo || x.o.name) + "　御中", "", "", "", "請求日", `${y}/${m}/${monthDays(S.month)}`], ["", "", "", "", S.cfg.general.issuer], ["", "", "", "", S.cfg.general.issuerAddr], ["下記の通りご請求申し上げます。"], [], ["ご請求金額（税込）", x.total, "", "", "対象期間", `${y}/${m}/01～${m}/${monthDays(S.month)}`], [], ["内訳", "数量", "単位", "単価", "金額", "備考"]].concat(invLines(x)).concat([["", "", "", "小計", x.sub], ["", "", "", "消費税", x.tax], ["", "", "", "合計", x.total]]) }));
    return saveXlsx(`請求_${S.month}.xlsx`, sheets); }
  if (a === "xlsMaster") { const sheets = [{ name: "店舗マスタ", rows: [GRIDS.stores.cols.map(c => c[1])].concat(S.stores.map(r => GRIDS.stores.cols.map(c => r[c[0]]))) },
    { name: "商品マスタ", rows: [GRIDS.products.cols.filter(c => c[0] !== "calc").map(c => c[1])].concat(S.products.map(r => GRIDS.products.cols.filter(c => c[0] !== "calc").map(c => r[c[0]]))) }]
    .concat(["vehicles", "vendors", "trunks"].map(k => ({ name: MTABS.find(x => x[0] === k)[1], rows: [GRIDS[k].cols.map(c => c[1])].concat((S.cfg[GRIDS[k].cfg] || []).map(r => GRIDS[k].cols.map(c => r[c[0]]))) })));
    return saveXlsx("マスタ.xlsx", sheets); }
  if (a === "carry") { const pm = prevMonth(S.month); try { busy(true, "前月を読み込み中"); const pAct = await DB.where("actual", "month", pm); const pInv = (await DB.get("inv", pm)) || { owners: {} };
      const keep = { act: S.act, inv: S.inv }; S.act = { month: pm, docs: pAct }; S.inv = { month: pm, data: pInv };
      const carry = {}; S.cfg.owners.forEach(o => { const c = invCalc(o.name); carry[o.name] = { cs: c.endStock, pl: c.lastPl }; });
      S.act = keep.act; S.inv = keep.inv; S.inv.data.owners = S.inv.data.owners || {};
      S.cfg.owners.forEach(o => { const od = S.inv.data.owners[o.name] = S.inv.data.owners[o.name] || { prev: {}, days: {} }; od.prev = { cs: carry[o.name].cs, pl: carry[o.name].pl }; });
      await DB.set("inv", S.month, S.inv.data); toast("前月末の在庫とPLを繰り越しました"); render(); } catch (e) { toast(dbErr(e), true); } finally { busy(false); } return; }
  if (a === "mSave") return masterSave();
  if (a === "mReset") { startEdit(S.mtab); return render(); }
  if (a === "mAdd") { S.mEdit.unshift(GRIDS[S.mtab].blank()); S.dirty = true; S.mq = ""; return render(); }
  if (a === "mAddUn") { const add = S.mtab === "stores" ? unregStores() : S.mtab === "districts" ? unregDistricts(S.mEdit) : unregProducts(); S.mEdit = add.concat(S.mEdit); S.dirty = true; S.mq = ""; toast(`${add.length}件を追加しました。内容を入れて保存してください`); return render(); }
  if (a === "mDel") { S.mEdit.splice(+b.dataset.row, 1); S.dirty = true; return render(); }
  if (a === "pAdd") { const k = b.dataset.k; S.mEdit[k].push(k === "vtypes" ? { type: "", kanzan: "", maxSai: "" } : k === "areaPrice" ? { area: "", price: "" } : { rank: "", min: "", prices: {} }); S.dirty = true; return render(); }
});
document.addEventListener("change", async e => {
  const el = e.target;
  if (el.id === "date") { if (el.value && el.value !== S.date) { S.date = el.value; busy(true, "読み込み中"); try { await loadDay(); } catch (er) { toast(dbErr(er), true); } busy(false); render(); } return; }
  if (el.id === "month") { if (el.value && el.value !== S.month) { S.month = el.value; render(); try { await loadMonth(S.month); } catch (er) { toast(dbErr(er), true); } render(); } return; }
  if (el.dataset.file) { const f = el.files[0]; el.value = ""; if (f) importFile(el.dataset.file, f); return; }
  if (el.dataset.tariffxls !== undefined) { const f = el.files[0]; el.value = ""; if (f) importTariffExcel(f); return; }
  if (el.dataset.masterxls !== undefined) { const f = el.files[0]; el.value = ""; if (f) importMastersFromExcel(f); return; }
  if (el.dataset.assign) return setAssign(el.dataset.assign, el.value);
  if (el.dataset.cell) { const [i, ci] = el.dataset.cell.split(":").map(Number); const col = GRIDS[S.mtab].cols[ci]; const v = col[3] === "bool" ? el.checked : numIf(el.value, col[3] === "num"); S.mEdit[i][col[0]] = v; markDirty(); return; }
  if (el.dataset.in) { const [i, k] = el.dataset.in.split(":"); inRows[+i][k] = el.value; if (k === "owner" || k === "item") renderKeep(); return; }
  if (el.dataset.se) { const [k, f] = el.dataset.se.split(/:(?=[^:]+$)/); const e = stockEdit[k] || (stockEdit[k] = {}); e[f] = f === "qty" ? el.value : el.value.trim(); renderKeep(); return; }
  if (el.dataset.lc) { const [i, c] = el.dataset.lc.split(":").map(Number); locEdit[i][c] = c === 3 || c === 4 ? Engine.num(el.value) : el.value; renderKeep(); return; }
  if (el.dataset.locowner !== undefined) { const set = new Set(locOwners()); if (el.checked) set.add(el.dataset.locowner); else set.delete(el.dataset.locowner); S.cfg.locOwners = S.cfg.owners.map(o => o.name).filter(n => set.has(n)); try { await saveConfig(); await loadLoc(true); } catch (er) { toast(dbErr(er), true); } render(); return; }
  if (el.id === "locOwner") { locOwner = el.value; render(); return; }
  if (el.dataset.locfile !== undefined) { const f = el.files[0]; el.value = ""; if (!locEdit) locEdit = clone(LOC.locs); if (f) importLocFile(f); return; }
  if (el.dataset.infile !== undefined) { const f = el.files[0]; el.value = ""; if (f) importInFile(f); return; }
  if (el.dataset.inowner !== undefined) { inFileOwner = el.value; return; }
  if (el.dataset.zaipdf !== undefined) { const f = el.files[0]; el.value = ""; if (f) importZaiPdf(f); return; }
  if (el.dataset.stockfile !== undefined) { const f = el.files[0]; el.value = ""; if (f) importStockFile(f); return; }
  if (el.dataset.pinlink !== undefined) { const v = el.value.trim(); const d = el.dataset.pinlink;
    if (!v || v === "自動") delete S.mEdit[d]; else if (v === "なし") S.mEdit[d] = "-"; else { const k = v.replace("｜", "|"); if (!S.pins.some(p => pinKey(p) === k)) { toast("その名前のピンはありません。一覧から選んでください", true); return; } S.mEdit[d] = k; }
    markDirty(); return; }
  if (el.dataset.pinskml !== undefined) { const f = el.files[0]; el.value = ""; if (f) importPinsKml(f); return; }
  if (el.dataset.ny) { const [k, f] = el.dataset.ny.split(/:(?=(?:off|name|split)$)/); const v = S.mEdit[k] || (S.mEdit[k] = {}); v[f] = f === "name" ? el.value : el.checked; markDirty(); return; }
  if (el.dataset.dist) { const [k, i] = el.dataset.dist.split(":"); const v = S.mEdit[k] || (S.mEdit[k] = ["", ""]); v[+i] = +i === 0 ? numIf(el.value, true) : el.value; markDirty(); return; }
  if (el.dataset.ownerF) { const [i, k] = el.dataset.ownerF.split(/:(.+)/); const isNum = (OWNER_FIELDS.find(f => f[0] === k) || [])[2]; setP(S.mEdit[+i], k, numIf(el.value, isNum)); markDirty(); return; }
  if (el.dataset.p) { const path = el.dataset.p; const isNum = el.classList.contains("num"); setP(S.mEdit, path, numIf(el.value, isNum)); markDirty(); return; }
  if (el.dataset.regions !== undefined) { S.mEdit.rankRegions = el.value.split(/[,、]/).map(s => s.trim()).filter(Boolean); markDirty(); render(); return; }
  if (el.dataset.dc) { S.mEdit.dispatch[el.dataset.dc] = numIf(el.value, el.classList.contains("num")); markDirty(); return; }
  if (el.dataset.places !== undefined) { S.mEdit.places = el.value.split(/\r?\n/).map(l => l.split(/[,\t]/).map(s => s.trim())).filter(r => r.length >= 4 && r[1]).map(r => [r[0], r[1], Number(r[2]), Number(r[3])]); markDirty(); return; }
  if (el.dataset.inv) { const [k, d] = el.dataset.inv.split(":"); const od = invOwnerData(invOwner); const v = el.value.trim() === "" ? "" : Engine.num(el.value);
    if (k === "prev") od.prev[d] = v; else { od.days[d] = od.days[d] || {}; if (v === "") delete od.days[d][k]; else od.days[d][k] = v; }
    saveLater("inv", S.month, () => S.inv.data); renderKeep(); return; }
  if (el.dataset.bill) { const [o, k] = el.dataset.bill.split(":"); S.bill.data.owners = S.bill.data.owners || {}; const ob = S.bill.data.owners[o] = S.bill.data.owners[o] || {}; ob[k] = el.value.trim() === "" ? "" : Engine.num(el.value); saveLater("bill", S.month, () => S.bill.data); renderKeep(); return; }
});
document.addEventListener("input", e => { if (e.target.id === "locq") { locQ = e.target.value; clearTimeout(window.__lqT); window.__lqT = setTimeout(() => { const pos = e.target.selectionStart; render(); const m = $("#locq"); if (m) { m.focus(); try { m.setSelectionRange(pos, pos); } catch (x) {} } }, 250); return; } if (e.target.id === "tc-w" || e.target.id === "tc-k") { S[e.target.id === "tc-w" ? "tcW" : "tcK"] = e.target.value; const o = $("#tc-out"); if (o) o.textContent = tariffTry(); return; } if (e.target.id === "mq") { S.mq = e.target.value; clearTimeout(window.__mqT); window.__mqT = setTimeout(() => { const pos = e.target.selectionStart; render(); const m = $("#mq"); if (m) { m.focus(); try { m.setSelectionRange(pos, pos); } catch (x) {} } }, 250); } });
function renderKeep() { setTimeout(() => { const a = document.activeElement, id = a && a.id; const sel = a && typeof a.selectionStart === "number" ? [a.selectionStart, a.selectionEnd] : null; render(); if (id) { const x = document.getElementById(id); if (x) { x.focus(); if (sel) try { x.setSelectionRange(sel[0], sel[1]); } catch (e) {} } } }, 0); }
function markDirty() { if (!S.dirty) { S.dirty = true; const sb = document.querySelector(".savebar"); if (sb) { sb.classList.add("on"); sb.querySelector("span").textContent = "保存していない変更があります"; sb.querySelectorAll("button").forEach(x => x.disabled = false); } } }
function invOwnerData(o) { S.inv.data.owners = S.inv.data.owners || {}; const od = S.inv.data.owners[o] = S.inv.data.owners[o] || { prev: {}, days: {} }; od.prev = od.prev || {}; od.days = od.days || {}; return od; }
document.addEventListener("keydown", e => { if (!$("#ask").hidden && e.key === "Escape") askDone(false); });
window.addEventListener("beforeunload", e => { if (S.dirty) { e.preventDefault(); e.returnValue = ""; } });

/* ドラッグ＆ドロップ（取込） */
document.addEventListener("dragover", e => { if ((S.tab === "import" || S.tab === "loc") && e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); const d = e.target.closest(".drop"); document.querySelectorAll(".drop").forEach(x => x.classList.toggle("hot", x === d)); document.body.classList.add("dragging"); } });
document.addEventListener("dragleave", e => { if (!e.relatedTarget) { document.body.classList.remove("dragging"); document.querySelectorAll(".drop").forEach(x => x.classList.remove("hot")); } });
document.addEventListener("drop", async e => {
  if (S.tab !== "import" && S.tab !== "loc") return; e.preventDefault(); document.body.classList.remove("dragging"); document.querySelectorAll(".drop").forEach(x => x.classList.remove("hot"));
  let files = [...(e.dataTransfer.files || [])]; if (!files.length) return;
  // PDFは大塚の在庫表（棚卸業務指示書）として読み込む（確認なし）
  const pdfs = files.filter(f => /\.pdf$/i.test(f.name)); files = files.filter(f => !/\.pdf$/i.test(f.name));
  for (const f of pdfs) await importZaiPdf(f, true);
  if (!files.length) return;
  // 在庫の画面では入庫データとして読む
  if (S.tab === "loc") { for (const f of files) await importInFile(f); return; }
  // 大塚の入出庫データ（FD形式）は中身を見て、入庫の行は入庫の表へ、売上の行は出荷の取込へ
  const rest = [];
  for (const f of files) { let fd = null; if (/\.(csv|txt|xlsx?)$/i.test(f.name)) { try { fd = fdInfo((await readRows(f)).filter(r => r.some(c => String(c ?? "").trim()))); } catch (er) { fd = null; } }
    if (fd && fd.ins && !fd.sales) { await importInFile(f); continue; }
    if (fd && fd.ins) await importInFile(f, { stay: true });
    if (fd) f._fd = true; rest.push(f); }
  files = rest; if (!files.length) return;
  const card = e.target.closest(".drop");
  if (card && card.dataset.owner && files.length === 1) return importFile(card.dataset.owner, files[0]);
  // ファイル名でわからなくても、大塚の出荷データの形（倉庫取引区分・物流コード…の列）なら大塚
  const otsuka = (S.cfg.owners.find(o => /大塚/.test(o.name)) || {}).name;
  const miss = [];
  for (const f of files) { const o = guessOwner(f.name) || (f._fd && otsuka); if (o) await importFile(o, f); else miss.push(f.name); }
  if (miss.length) toast(`荷主がわからないファイル：${miss.join("、")}。各社の枠にドロップしてください（荷主設定の「取込ファイル名に含む文字」で自動判断できます）`, true);
});

/* ---------- 起動 ---------- */
(async function boot() {
  $("#tabs").innerHTML = TABS.map(([k, l]) => `<button data-tab="${k}">${l}</button>`).join("");
  S.cfg = emptyConfig(); S.tariff = Engine.normTariff({ d: [], w: [], v: [] }); buildIx(); S.day = { files: {}, assign: [] };
  render();
  const [db, dl] = await Promise.all([claude.use("db"), claude.use("downloads")]);
  S.db = db; S.dl = dl;
  if (!db) { $("#banner").hidden = false; $("#banner").textContent = "保存機能につながっていません。サインインしているか、共有の権限を確認してください（このままでは取込や配車を保存できません）。"; }
  try { busy(true, "マスタを読み込み中"); if (db) { const ok = await loadMasters(); if (!ok) S.tab = "master", S.mtab = "excel"; } await loadDay(); }
  catch (e) { toast(dbErr(e), true); } finally { busy(false); }
  S.ready = true; render();
})();

/* ルート図 ⇔ 配車ボードの連動 */
document.addEventListener("mouseover", e => { const c = e.target.closest && e.target.closest(".dcard[data-di]"); document.querySelectorAll(".mpt.hot").forEach(x => x.classList.remove("hot"));
  if (c) { const p = document.querySelector(`.mpt[data-di="${c.dataset.di}"]`); if (p) { p.classList.add("hot"); p.parentNode.appendChild(p); } } });
document.addEventListener("click", e => { const p = e.target.closest && e.target.closest(".mpt[data-di]"); if (!p) return; const c = document.querySelector(`.dcard[data-di="${p.dataset.di}"]`);
  if (c) { c.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" }); c.classList.remove("flash"); void c.offsetWidth; c.classList.add("flash"); } });

/* 固定ヘッダーの高さ（未配車の列を上に残す位置に使う） */
function syncHeadH() { const h = document.querySelector("header.top"); if (h) document.documentElement.style.setProperty("--headh", h.getBoundingClientRect().height + "px"); }
addEventListener("resize", syncHeadH); new MutationObserver(syncHeadH).observe(document.body, { childList: true }); setTimeout(syncHeadH, 300);

