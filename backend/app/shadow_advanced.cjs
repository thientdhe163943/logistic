const EPSILON = 1e-6;
const evaluate = (solver, vehicle, route) => solver.evalRoute(route, vehicle.cap, vehicle.tons);
const flexible = (route, stops) => route.every(index => stops[index].kind === 'automatic');

function consolidate(solver, routes, vehicles, stops) {
  const changes = [];
  const regular = vehicles.filter(vehicle => vehicle.category === 'REGULAR' && vehicle.available);
  for (const spot of vehicles.filter(vehicle => vehicle.category === 'SPOT')) {
    const source = routes[spot.id];
    if (!source.length || !flexible(source, stops)) continue;
    const candidate = { ...routes };
    let placed = 0;
    let extraKm = -evaluate(solver, spot, source).dist;
    for (const index of source) {
      let best;
      for (const vehicle of regular) {
        const route = candidate[vehicle.id];
        if (!evaluate(solver, vehicle, route).ok) continue;
        const before = evaluate(solver, vehicle, route);
        for (let position = 0; position <= route.length; position++) {
          const next = [...route.slice(0, position), index, ...route.slice(position)];
          const after = evaluate(solver, vehicle, next);
          const delta = after.dist - before.dist;
          if (after.ok && (!best || delta < best.delta)) best = { vehicle, next, delta };
        }
      }
      if (!best) break;
      candidate[best.vehicle.id] = best.next;
      extraKm += best.delta;
      placed++;
    }
    const reason = placed !== source.length ? 'insufficient_regular_capacity'
      : extraKm > EPSILON ? 'distance_increase' : 'spot_consolidated';
    changes.push({ vehicle_id: Number(spot.id), reason, distance_delta_km: placed === source.length ? extraKm : null });
    if (reason === 'spot_consolidated') Object.assign(routes, candidate, { [spot.id]: [] });
  }
  return changes;
}

function crossings(route, stops) {
  return route.slice(1).filter((index, position) =>
    stops[index].region !== stops[route[position]].region).length;
}

function returnDistance(route, evaluation, stops, options) {
  const last = evaluation.rows.at(-1);
  return (evaluation.end - last.arrive - last.wait - options.svcBase
    - options.svcPer * stops[route.at(-1)].sai) * options.speed / 60;
}

function reorder(solver, routes, vehicles, stops, options, objective) {
  const changes = [];
  for (const vehicle of vehicles) {
    const route = routes[vehicle.id];
    if (route.length < 2 || !flexible(route, stops)) continue;
    if (objective === 'regional' && route.some(index => !stops[index].region)) continue;
    const before = evaluate(solver, vehicle, route);
    if (!before.ok) continue;
    const score = (sequence, evaluation) => {
      if (objective === 'regional') return crossings(sequence, stops);
      return returnDistance(sequence, evaluation, stops, options);
    };
    const originalScore = score(route, before);
    let bestScore = originalScore;
    let bestRoute = route;
    let bestEvaluation = before;
    const candidates = [route.slice().reverse()];
    for (let index = 0; index < route.length - 1; index++) {
      const moved = route.slice();
      moved.push(...moved.splice(index, 1));
      candidates.push(moved);
    }
    for (const candidate of candidates) {
      const after = evaluate(solver, vehicle, candidate);
      if (!after.ok || after.dist > before.dist + EPSILON || after.end > before.end + EPSILON) continue;
      const value = score(candidate, after);
      if (value >= bestScore - EPSILON) continue;
      bestScore = value;
      bestRoute = candidate;
      bestEvaluation = after;
    }
    if (bestRoute === route) continue;
    routes[vehicle.id] = bestRoute;
    changes.push({ vehicle_id: Number(vehicle.id), reason: objective,
      before_score: originalScore, after_score: bestScore,
      distance_delta_km: bestEvaluation.dist - before.dist,
      return_delta_minutes: bestEvaluation.end - before.end });
  }
  return changes;
}

module.exports = { consolidate, reorder, crossings, returnDistance };
