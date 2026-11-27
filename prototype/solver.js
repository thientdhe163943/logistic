/* ===== 自動配車（才数・位置・納品時間） ===== */
const Solver = (() => {
  const DETOUR_KM = 8, DETOUR_PER_SAI = 1.0;   // 8km以上の寄り道で 1才あたり1km を超える届先は外す
  function hav(a, b) { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dg = (b.lng - a.lng) * r;
    const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); }
  const toMin = s => { if (s == null) return null; s = String(s).trim().replace("：", ":"); if (!s) return null;
    let m = s.match(/^(\d{1,2}):(\d{2})/); if (m) return +m[1] * 60 + +m[2];
    m = s.match(/^0?\.\d+$/); if (m) return Math.round(parseFloat(s) * 1440);
    m = s.match(/^(\d{1,2})(\d{2})$/); if (m) return +m[1] * 60 + +m[2];
    m = s.match(/^(\d{1,2})時?$/); if (m) return +m[1] * 60; return null; };
  const fmt = m => { if (m == null || isNaN(m)) return ""; m = Math.round(m); return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0"); };

  /* ctx: {opt:{depotLat,depotLng,start,end,speed,road,svcBase,svcPer}, stops:[{lat,lng,sai,ws,we}]} */
  function make(opt, stops) {
    const P = [{ lat: +opt.depotLat, lng: +opt.depotLng }].concat(stops.map(s => s.lat == null ? { lat: +opt.depotLat, lng: +opt.depotLng } : s));
    const rf = opt.road > 0 ? +opt.road : 1.3;
    const D = P.map(a => P.map(b => hav(a, b) * rf));
    const sp = opt.speed > 0 ? +opt.speed : 30, st0 = toMin(opt.start) ?? 420, lim = toMin(opt.end);
    const sb = +opt.svcBase || 0, spc = +opt.svcPer || 0;
    // 車格の制限（例：2t以下・大型不可・4t以下不可）。tons＝車両の車格（t）
    const fitsT = (o, tons) => !tons || ((o.maxT == null || tons <= o.maxT) && (o.minT == null || tons >= o.minT));
    // vx：車格（t）か {tons, kg}（kg＝最大重量）
    function evalRoute(st, cap, vx) {
      const tons = vx && typeof vx === "object" ? vx.tons : vx, capKg = vx && typeof vx === "object" ? vx.kg : null;
      let t = st0, pos = 0, dist = 0, load = 0, kg = 0, wait = 0, late = 0, vehNG = 0; const rows = [];
      for (const s of st) { const d = D[pos][s + 1]; dist += d; t += d / sp * 60; const a = t, o = stops[s];
        if (o.ws != null && t < o.ws) { wait += o.ws - t; t = o.ws; }
        const lt = o.we != null && a > o.we; if (lt) late++;
        const ng = !fitsT(o, tons); if (ng) vehNG++;
        rows.push({ s, arrive: a, wait: t - a, late: lt, vehNG: ng });
        t += sb + spc * o.sai; load += o.sai; kg += +o.weight || 0; pos = s + 1; }
      if (st.length) { const d = D[pos][0]; dist += d; t += d / sp * 60; }
      const overTime = lim != null && st.length > 0 && t > lim, overKg = capKg > 0 && kg > capKg + 1e-6, overLoad = (cap != null && load > cap + 1e-6) || overKg;
      return { ok: !late && !overTime && !overLoad && !vehNG, dist, load, kg, wait, end: t, rows, late, overTime, overLoad, overKg, vehNG };
    }
    const accept = (r, b, cap) => r.ok || (!b.ok && r.load <= cap && r.late <= b.late && r.vehNG <= b.vehNG && (!r.overTime || b.overTime));
    const cost = (r, b) => (r.dist - b.dist) + (r.wait - b.wait) * sp / 60 * 0.3;
    function insertBest(st, s, cap, tons) { const b = evalRoute(st, cap, tons); let best = null;
      for (let p = 0; p <= st.length; p++) { const ns = st.slice(0, p).concat([s], st.slice(p)); const r = evalRoute(ns, cap, tons);
        const c = cost(r, b) + r.late * 1e5 + r.vehNG * 1e5 + (r.overTime ? 1e4 : 0); if (!best || c < best.c) best = { c, ns }; }
      return best.ns; }
    function twoOpt(st, cap, tons) { let best = st.slice(), bv = evalRoute(best, cap, tons), imp = true, g = 0;
      while (imp && g++ < 40) { imp = false;
        for (let i = 0; i < best.length - 1; i++) for (let k = i + 1; k < best.length; k++) {
          const ns = best.slice(0, i).concat(best.slice(i, k + 1).reverse(), best.slice(k + 1)); const r = evalRoute(ns, cap, tons);
          if ((r.ok || (!bv.ok && r.late <= bv.late)) && r.dist < bv.dist - 1e-6) { best = ns; bv = r; imp = true; } } }
      return best; }
    function order(idxs, cap, tons) { let st = []; for (const s of idxs) st = insertBest(st, s, cap, tons); return twoOpt(st, cap, tons); }
    /* vehicles:[{id,cap}], pinned:{vehId:[idx]}, free:[idx] → {routes:{vehId:[idx]}, left:[idx]}
       距離を短くする方針：近くて才数の多い届先から積み、積んだ後に車両間の入替えで走行距離を減らす */
    function solve(vehicles, pinned, free) {
      const routes = {}, fixed = new Set(), pin = new Set(), capOf = {}, tonsOf = {};
      vehicles.forEach(v => { capOf[v.id] = v.cap; tonsOf[v.id] = v.tons; routes[v.id] = []; if (pinned[v.id] && pinned[v.id].length) { routes[v.id] = order(pinned[v.id], v.cap, v.tons); fixed.add(v.id); pinned[v.id].forEach(i => pin.add(i)); } });
      const un = new Set(free.filter(i => stops[i].lat != null));
      const eff = (dd, sai) => (dd + 0.5) / (sai + 8);          // 1才あたりの追加走行km（小さいほど良い）
      for (const v of vehicles.slice().sort((a, b) => b.cap - a.cap)) {
        if (!un.size) break;
        let st = routes[v.id].slice();
        if (!st.length) { let best = null;
          for (const i of un) { const r = evalRoute([i], v.cap, v.tons); if (!r.ok) continue; const sc = eff(r.dist, stops[i].sai) + (stops[i].we != null ? -0.02 : 0); if (!best || sc < best.sc) best = { sc, i }; }
          if (!best) continue; st = [best.i]; un.delete(best.i); }
        for (;;) { const b = evalRoute(st, v.cap, v.tons); let best = null;
          for (const u of un) { if (b.load + stops[u].sai > v.cap + 1e-6 || (v.tons && v.tons.kg > 0 && b.kg + (+stops[u].weight || 0) > v.tons.kg + 1e-6)) continue;
            for (let p = 0; p <= st.length; p++) { const ns = st.slice(0, p).concat([u], st.slice(p)); const r = evalRoute(ns, v.cap, v.tons);
              if (!accept(r, b, v.cap)) continue; const dd = r.dist - b.dist; if (dd > DETOUR_KM && dd / Math.max(stops[u].sai, 0.1) > DETOUR_PER_SAI) continue; const c = eff(cost(r, b), stops[u].sai); if (!best || c < best.c) best = { c, ns, u }; } }
          if (!best) break; st = best.ns; un.delete(best.u); }
        routes[v.id] = twoOpt(st, v.cap, v.tons);
      }
      improve(vehicles, routes, pin, capOf, un, tonsOf);
      // 固定のないルートは積める一番小さい車へ
      const flex = vehicles.filter(v => !fixed.has(v.id) && routes[v.id].length).map(v => ({ st: routes[v.id], load: evalRoute(routes[v.id], 1e9).load }))
        .sort((a, b) => b.load - a.load);
      const free2 = vehicles.filter(v => !fixed.has(v.id)).sort((a, b) => a.cap - b.cap); const used = new Set(); const re = {}; let ok = true;
      for (const r of flex) { const v = free2.find(v => !used.has(v.id) && v.cap >= r.load - 1e-6 && !evalRoute(r.st, 1e9, v.tons).vehNG); if (!v) { ok = false; break; } used.add(v.id); re[v.id] = r.st; }
      if (ok) vehicles.forEach(v => { if (!fixed.has(v.id)) routes[v.id] = re[v.id] || []; });
      const inR = new Set(Object.values(routes).flat());
      return { routes, left: stops.map((_, i) => i).filter(i => !inR.has(i)) };
    }
    /* 改善：届先の移し替え・入れ替え・未配車との差し替え（積載と時間の条件は守る） */
    function improve(vehicles, routes, pin, capOf, un, tonsOf) {
      const ids = vehicles.map(v => v.id); const ev = {}; ids.forEach(k => ev[k] = evalRoute(routes[k], capOf[k], tonsOf[k]));
      const okPair = (a, b, ra, rb) => (ra.ok || !ev[a].ok && ra.late <= ev[a].late && !ra.overLoad && ra.vehNG <= ev[a].vehNG) && (rb.ok || !ev[b].ok && rb.late <= ev[b].late && !rb.overLoad && rb.vehNG <= ev[b].vehNG);
      const bestIns = (st, s, cap, tons) => { let best = null; for (let p = 0; p <= st.length; p++) { const ns = st.slice(0, p).concat([s], st.slice(p)); const r = evalRoute(ns, cap, tons); const k = (r.ok ? 0 : 1e6) + r.late * 1e5 + r.vehNG * 1e5 + (r.overTime ? 1e4 : 0) + r.dist; if (!best || k < best.k) best = { ns, r, k }; } return best; };
      for (let iter = 0; iter < 30; iter++) {
        let improved = false;
        // 1) 移し替え：Aの届先をBへ
        for (const a of ids) for (const s of routes[a].slice()) { if (pin.has(s)) continue;
          const sa = routes[a].filter(x => x !== s); const ra = evalRoute(sa, capOf[a], tonsOf[a]);
          for (const b of ids) { if (b === a) continue; const bi = bestIns(routes[b], s, capOf[b], tonsOf[b]); if (!bi) continue;
            const gain = ev[a].dist + ev[b].dist - ra.dist - bi.r.dist;
            if (gain > 0.3 && okPair(a, b, ra, bi.r)) { routes[a] = sa; routes[b] = bi.ns; ev[a] = ra; ev[b] = bi.r; improved = true; break; } }
        }
        // 2) 入れ替え：Aのsと Bのt
        for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) { const a = ids[x], b = ids[y];
          let done = false;
          for (const s of routes[a]) { if (done || pin.has(s)) continue;
            for (const t of routes[b]) { if (pin.has(t)) continue;
              const ia = bestIns(routes[a].filter(z => z !== s), t, capOf[a], tonsOf[a]), ib = bestIns(routes[b].filter(z => z !== t), s, capOf[b], tonsOf[b]);
              const gain = ev[a].dist + ev[b].dist - ia.r.dist - ib.r.dist;
              if (gain > 0.3 && okPair(a, b, ia.r, ib.r)) { routes[a] = ia.ns; routes[b] = ib.ns; ev[a] = ia.r; ev[b] = ib.r; improved = done = true; break; } } } }
        // 3) 差し替え：遠い届先を、近くて同じくらいの才数の未配車と入れ替え
        for (const a of ids) for (const s of routes[a].slice()) { if (pin.has(s)) continue;
          for (const u of un) { if (stops[u].sai < stops[s].sai * 0.6) continue;
            const bi = bestIns(routes[a].filter(z => z !== s), u, capOf[a], tonsOf[a]);
            if (bi.r.ok && ev[a].dist - bi.r.dist > 2) { routes[a] = bi.ns; ev[a] = bi.r; un.delete(u); un.add(s); improved = true; break; } } }
        // 4) 寄り道の割に積む量が少ない届先は外す（ほかの車・幹線で運ぶ方が効率的）
        const worth = (km, sai) => !(km > DETOUR_KM && km / Math.max(sai, 0.1) > DETOUR_PER_SAI);
        for (const a of ids) for (const s of routes[a].slice()) { if (pin.has(s)) continue;
          const sa = routes[a].filter(z => z !== s); const ra = evalRoute(sa, capOf[a], tonsOf[a]);
          if (!worth(ev[a].dist - ra.dist, stops[s].sai) && (ra.ok || !ev[a].ok)) { routes[a] = sa; ev[a] = ra; un.add(s); improved = true; } }
        // 5) 空きがあれば、寄り道が小さい未配車を追加
        for (const a of ids) { for (const u of [...un]) { const b0 = ev[a]; if (b0.load + stops[u].sai > capOf[a] + 1e-6 || (tonsOf[a] && tonsOf[a].kg > 0 && b0.kg + (+stops[u].weight || 0) > tonsOf[a].kg + 1e-6)) continue; const bi = bestIns(routes[a], u, capOf[a], tonsOf[a]);
          if (!worth(bi.r.dist - b0.dist, stops[u].sai)) continue;
          if (bi.r.ok || (!b0.ok && accept(bi.r, b0, capOf[a]))) { routes[a] = bi.ns; ev[a] = bi.r; un.delete(u); improved = true; } } }
        ids.forEach(k => { const t = twoOpt(routes[k], capOf[k], tonsOf[k]); const r = evalRoute(t, capOf[k], tonsOf[k]); if (r.dist < ev[k].dist - 1e-6) { routes[k] = t; ev[k] = r; improved = true; } });
        if (!improved) break;
      }
    }
    return { evalRoute, order, solve, D };
  }
  return { make, toMin, fmt, hav };
})();
if (typeof module !== "undefined") module.exports = Solver;

