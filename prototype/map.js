/* ===== 実際の地図（市区町村の境界・主要道路・川）にルートを重ねる ===== */
const MapView = (() => {
  const K = Math.cos(35.2 * Math.PI / 180);
  let geo = null, loading = false, view = null, fitKey = "";
  const W = 1000, H = 620;
  async function load() {
    if (geo || loading) return; loading = true;
    try { const [m, r] = await Promise.all([fetch("geo/munis.json").then(x => x.ok ? x.json() : null).catch(() => null), fetch("geo/roads.json").then(x => x.ok ? x.json() : null).catch(() => null)]);
      geo = { munis: (m && m.munis) || [], roads: (r && r.roads) || [], rivers: (r && r.rivers) || [] };
      geo.munis.forEach(mu => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; mu.r.forEach(rg => { for (let i = 0; i < rg.length; i += 2) { if (rg[i] < a) a = rg[i]; if (rg[i] > b) b = rg[i]; if (rg[i + 1] < c) c = rg[i + 1]; if (rg[i + 1] > d) d = rg[i + 1]; } }); mu.bb = [a, b, c, d]; });
    } finally { loading = false; } draw();
  }
  const px = (lng, lat) => [(lng * K - view.x0) * view.s, (view.y0 - lat) * view.s];
  function fit(pts) {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; pts.forEach(p => { if (p.lng < a) a = p.lng; if (p.lng > b) b = p.lng; if (p.lat < c) c = p.lat; if (p.lat > d) d = p.lat; });
    let w = (b - a) * K, h = d - c; const minW = 0.16; if (w < minW) { const m = (a + b) / 2; a = m - minW / 2 / K; b = m + minW / 2 / K; w = minW; } if (h < minW * 0.6) { const m = (c + d) / 2; c = m - minW * 0.3; d = m + minW * 0.3; h = minW * 0.6; }
    const s = Math.min(W / (w * 1.12), H / (h * 1.12)); view = { s, x0: (a + b) / 2 * K - W / 2 / s, y0: (c + d) / 2 + H / 2 / s };
  }
  function path(flat, close) { let d = ""; for (let i = 0; i < flat.length; i += 2) { const [x, y] = px(flat[i], flat[i + 1]); d += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1); } return d + (close ? "Z" : ""); }
  function draw() {
    const box = $("#map"); if (!box) return;
    if (!geo) { load(); }
    const dpt = { lat: +S.cfg.dispatch.depotLat, lng: +S.cfg.dispatch.depotLng };
    const routes = Object.values(S.routes).filter(r => !mapWho || r.v.driver === mapWho);
    const showUn = !mapWho || mapWho === "__un";
    const shown = routes.flatMap(r => r.order.map(i => S.dels[i])).concat(showUn ? S.dels.filter(d => !d.kind && d.lat != null) : []).filter(d => d.lat != null);
    const key = mapWho + "|" + shown.length + "|" + S.date;
    if (!view || key !== fitKey) { fit([dpt].concat(shown)); fitKey = key; }
    const lng0 = view.x0 / K, lng1 = (view.x0 + W / view.s) / K, lat1 = view.y0, lat0 = view.y0 - H / view.s;
    const vis = bb => !(bb[1] < lng0 || bb[0] > lng1 || bb[3] < lat0 || bb[2] > lat1);
    const zoom = view.s / 1000; // 目安：1度あたりのpx/1000
    let g = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="地図とルート" id="mapsvg"><g id="mapg">`;
    g += `<rect x="-${W}" y="-${H}" width="${W * 3}" height="${H * 3}" fill="var(--sea)"/>`;
    if (geo) {
      const ms = geo.munis.filter(m => vis(m.bb));
      g += `<g fill="var(--land)" stroke="var(--border)" stroke-width="${zoom > 3 ? 1 : 0.6}">` + ms.map(m => `<path d="${m.r.map(r => path(r, true)).join("")}"/>`).join("") + `</g>`;
      g += `<g fill="none" stroke="var(--river)" stroke-width="1.2" stroke-linecap="round">` + geo.rivers.filter(r => vis(r.bb)).map(r => `<path d="${path(r.p)}"/>`).join("") + `</g>`;
      const rd = geo.roads.filter(r => vis(r.bb));
      g += `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` + rd.filter(r => r.t !== 1).map(r => `<path d="${path(r.p)}" stroke="var(--road)" stroke-width="${zoom > 2.5 ? 2.2 : 1.4}"/>`).join("")
        + rd.filter(r => r.t === 1).map(r => `<path d="${path(r.p)}" stroke="var(--roadcase)" stroke-width="${zoom > 2.5 ? 5 : 3.6}"/><path d="${path(r.p)}" stroke="var(--hwy)" stroke-width="${zoom > 2.5 ? 3 : 2}"/>`).join("") + `</g>`;
      // 市区町村名（重ならないように）
      const placed = []; const labs = (S.jis || []).filter(c => c[4] > lng0 && c[4] < lng1 && c[3] > lat0 && c[3] < lat1).map(c => ({ c, p: px(c[4], c[3]) })).sort((a, b) => /区$/.test(a.c[2]) - /区$/.test(b.c[2]));
      g += `<g font-size="${zoom > 4 ? 12 : 10.5}" text-anchor="middle" fill="var(--citytx)" stroke="var(--land)" stroke-width="3" paint-order="stroke">` + labs.map(({ c, p }) => { const nm = c[2].replace(/^.+?郡/, ""); const w = nm.length * (zoom > 4 ? 12 : 10.5);
        if (placed.some(q => Math.abs(q[0] - p[0]) < (w + q[2]) / 2 + 4 && Math.abs(q[1] - p[1]) < 15)) return ""; placed.push([p[0], p[1], w]); return `<text x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}">${esc(nm)}</text>`; }).join("") + `</g>`;
    } else g += `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--muted)">地図を読み込み中…</text>`;
    // ルート
    routes.forEach(r => { const c = vColor(r.v.id); const ps = [dpt].concat(r.order.map(i => S.dels[i]).filter(d => d.lat != null), [dpt]).map(p => px(p.lng, p.lat));
      g += `<polyline points="${ps.map(p => p.map(x => x.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="var(--panel)" stroke-width="6" stroke-opacity=".8" stroke-linejoin="round"/><polyline points="${ps.map(p => p.map(x => x.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>`;
      r.order.forEach((i, n) => { const d = S.dels[i]; if (d.lat == null) return; const [x, y] = px(d.lng, d.lat); const w = r.ev.rows.find(z => z.s === i);
        g += `<g class="mpt" data-di="${i}"><title>${esc(r.v.driver)} ${n + 1}件目：${esc(d.dest)}${w ? `\n${Solver.fmt(w.arrive)}着` : ""}${d.ws != null || d.we != null ? `（指定 ${Solver.fmt(d.ws)}〜${Solver.fmt(d.we)}）` : ""}\n${N(KZ(d.sai), 1)}換算</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="${c}" stroke="#fff" stroke-width="2"/><text x="${x.toFixed(1)}" y="${(y + 3.6).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${n + 1}</text></g>`; }); });
    if (showUn) S.dels.filter(d => !d.kind && d.lat != null).forEach(d => { const [x, y] = px(d.lng, d.lat); g += `<g class="mpt" data-di="${d.i}"><title>未配車：${esc(d.dest)}\n${N(KZ(d.sai), 1)}換算</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="#fff" stroke="var(--bad)" stroke-width="2.5" stroke-dasharray="3 2"/></g>`; });
    const [dx, dy] = px(dpt.lng, dpt.lat); g += `<rect x="${dx - 10}" y="${dy - 10}" width="20" height="20" rx="4" fill="#1f2d29" stroke="#fff" stroke-width="2"/><text x="${dx}" y="${dy - 15}" text-anchor="middle" font-size="12" font-weight="700" fill="#1f2d29" stroke="var(--land)" stroke-width="3" paint-order="stroke">センター</text>`;
    g += `</g>`;
    const km = [1, 2, 5, 10, 20, 50, 100].find(k => k / 111 * view.s > 70) || 100, kw = km / 111 * view.s;
    g += `<g><rect x="${W - kw - 26}" y="${H - 30}" width="${kw + 16}" height="22" rx="4" fill="var(--panel)" opacity=".85"/><line x1="${W - kw - 18}" y1="${H - 14}" x2="${W - 18}" y2="${H - 14}" stroke="var(--ink)" stroke-width="2"/><text x="${W - kw / 2 - 18}" y="${H - 18}" text-anchor="middle" font-size="10" fill="var(--ink)">${km}km</text></g>`;
    g += `</svg><div class="mapctl"><button data-mapzoom="1.5" aria-label="拡大">＋</button><button data-mapzoom="0.667" aria-label="縮小">－</button><button data-mapzoom="fit" aria-label="全体を表示">全体</button></div>`;
    if (!geo || !geo.munis.length) g += ``;
    box.innerHTML = g;
  }
  function zoomAt(f, cx, cy) { if (!view) return; const s2 = Math.max(200, Math.min(80000, view.s * f)); const wx = view.x0 + cx / view.s, wy = view.y0 - cy / view.s; view.s = s2; view.x0 = wx - cx / s2; view.y0 = wy + cy / s2; draw(); }
  function svgPoint(e) { const svg = $("#mapsvg"); const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H, r]; }
  // 操作：ホイールで拡大縮小、ドラッグで移動
  let drag = null;
  document.addEventListener("wheel", e => { const svg = e.target.closest && e.target.closest("#mapsvg"); if (!svg) return; e.preventDefault(); const [x, y] = svgPoint(e); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, x, y); }, { passive: false });
  document.addEventListener("pointerdown", e => { const svg = e.target.closest && e.target.closest("#mapsvg"); if (!svg || e.target.closest(".mpt") || e.button > 0) return; const [, , r] = svgPoint(e); drag = { sx: e.clientX, sy: e.clientY, r, moved: false }; });
  document.addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true; const g = $("#mapg"); if (g) g.setAttribute("transform", `translate(${(dx / drag.r.width * W).toFixed(1)},${(dy / drag.r.height * H).toFixed(1)})`); });
  document.addEventListener("pointerup", e => { if (!drag) return; const d = drag; drag = null; if (!d.moved) return; view.x0 -= (e.clientX - d.sx) / d.r.width * W / view.s; view.y0 += (e.clientY - d.sy) / d.r.height * H / view.s; draw(); });
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-mapzoom]"); if (!b) return; const z = b.dataset.mapzoom; if (z === "fit") { view = null; draw(); } else zoomAt(+z, W / 2, H / 2); });
  return { draw, load };
})();

