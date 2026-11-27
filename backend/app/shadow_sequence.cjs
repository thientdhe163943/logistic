function applySequences(solver, routes, vehicles, stops, preferences, preservesObjectives = () => true) {
  const traces = [];
  const locked = new Set();
  const identity = (index, key) => {
    const stop = stops[index];
    return stop.owner === key[0] && stop.store_code === key[1];
  };
  for (const preference of preferences) {
    const trace = { id: preference.id, status: 'not_applicable', reason: 'not_adjacent' };
    traces.push(trace);
    if ([preference.a, preference.b].some(key =>
      stops.filter((_, index) => identity(index, key)).length > 1)) {
      trace.reason = 'ambiguous_stops';
      continue;
    }
    const candidates = [];
    let already = false;
    for (const vehicle of vehicles) {
      const route = routes[vehicle.id];
      const a = route.findIndex(index => identity(index, preference.a));
      const b = route.findIndex(index => identity(index, preference.b));
      if (a < 0 || b < 0) continue;
      if (b === a + 1) already = true;
      else candidates.push({ vehicle, a, b });
    }
    if (already || candidates.length > 1) {
      trace.reason = already ? 'already_satisfied' : 'ambiguous_stops';
      if (already) trace.status = 'already_satisfied';
      continue;
    }
    if (!candidates.length) continue;
    trace.status = 'rejected';
    const { vehicle, a, b } = candidates[0];
    const route = routes[vehicle.id];
    const affected = route.slice(Math.min(a, b), Math.max(a, b) + 1);
    if (affected.some(index => stops[index].kind !== 'automatic' || locked.has(index))) {
      trace.reason = 'protected_stop';
      continue;
    }
    const candidate = route.slice();
    const [moved] = candidate.splice(b, 1);
    candidate.splice(a + (b > a ? 1 : 0), 0, moved);
    const before = solver.evalRoute(route, vehicle.cap, vehicle.tons);
    const after = solver.evalRoute(candidate, vehicle.cap, vehicle.tons);
    if (!before.ok || !after.ok) {
      trace.reason = 'route_constraint';
    } else if (after.dist > before.dist + 1e-6) {
      trace.reason = 'distance_increase';
    } else if (!preservesObjectives(route, candidate, before, after)) {
      trace.reason = 'higher_priority_objective';
    } else {
      routes[vehicle.id] = candidate;
      for (const index of affected) locked.add(index);
      trace.status = 'applied';
      trace.reason = a === b + 1 ? 'feasible_adjacent_swap' : 'feasible_relocation';
    }
  }
  return traces;
}

module.exports = { applySequences };
