const fs = require('node:fs');
const Solver = require(process.argv[2]);
const { applySequences } = require('./shadow_sequence.cjs');
const { consolidate, reorder, crossings, returnDistance } = require('./shadow_advanced.cjs');
const { options, stops: shipments, vehicles, pinned: pinnedShipments, free: freeShipments,
  preferences, strategies = [], manual_orders = {}, merge_physical_stops = false, regular_first = false,
  comparison_keys = [] } =
  JSON.parse(fs.readFileSync(0, 'utf8'));
const stops = [];
const shipmentToStop = new Map();
const groupedIndices = (indices, consecutive = false) => {
  const groups = new Map();
  const result = [];
  for (const index of indices) {
    const shipment = shipments[index];
    const group = merge_physical_stops && shipment.physical_group !== undefined
      ? JSON.stringify(shipment.physical_group) : undefined;
    let stopIndex = groups.get(group);
    if (group === undefined || stopIndex === undefined || (consecutive && stopIndex !== result.at(-1))) {
      stopIndex = stops.length;
      stops.push({ ...shipment, members: [shipment] });
      result.push(stopIndex);
      if (group !== undefined) groups.set(group, stopIndex);
    } else {
      const stop = stops[stopIndex];
      stop.members.push(shipment);
      stop.sai += shipment.sai;
      stop.weight += shipment.weight;
      if (shipment.minT != null) stop.minT = Math.max(stop.minT ?? -Infinity, shipment.minT);
      if (shipment.maxT != null) stop.maxT = Math.min(stop.maxT ?? Infinity, shipment.maxT);
    }
    shipmentToStop.set(shipment.key, stopIndex);
  }
  return result;
};
const pinned = Object.fromEntries(Object.entries(pinnedShipments).map(([vehicleId, indices]) => {
  const manual = manual_orders[vehicleId] ?? [];
  if (!merge_physical_stops || !manual.length) return [vehicleId, groupedIndices(indices)];
  const byKey = new Map(indices.map(index => [shipments[index].key, index]));
  const sorted = new Set(manual.map(key => byKey.get(key)).filter(index => index !== undefined));
  // Keep unlisted stops independent so grouping cannot insert one into a manual sequence.
  return [vehicleId, [...groupedIndices(sorted, true),
    ...indices.filter(index => !sorted.has(index)).flatMap(index => groupedIndices([index]))]];
}));
const free = groupedIndices(freeShipments);
const started = performance.now();
const solver = Solver.make(options, stops);
function solveRoutes() {
  if (!regular_first) return solver.solve(vehicles, pinned, free);
  const first = solver.solve(vehicles.map(vehicle => ({
    ...vehicle, automatic: vehicle.automatic !== false && vehicle.category === 'REGULAR',
  })), pinned, free);
  if (!first.left.length) return first;
  const remaining = new Set(first.left);
  return solver.solve(vehicles.map(vehicle => ({
    ...vehicle, automatic: vehicle.automatic !== false && vehicle.category !== 'REGULAR',
  })), first.routes, free.filter(index => remaining.has(index)));
}
const result = solveRoutes();
for (const vehicle of vehicles) {
  const manual = manual_orders[vehicle.id];
  if (!manual?.length) continue;
  const route = result.routes[vehicle.id];
  const indices = new Set(route);
  const fixed = new Set(pinned[vehicle.id]);
  const sequence = [...new Set(manual.map(key => shipmentToStop.get(key))
    .filter(index => fixed.has(index) && indices.has(index)))];
  const ordered = new Set(sequence);
  let cursor = 0;
  const reordered = route.map(index => ordered.has(index) ? sequence[cursor++] : index);
  // An automatic insertion derived from the previous order may violate a delivery window.
  // Retain the locked stops and put those automatic insertions back into the unassigned list.
  if (!solver.evalRoute(reordered, vehicle.cap, vehicle.tons).ok) {
    result.left.push(...reordered.filter(index => !fixed.has(index)));
    result.routes[vehicle.id] = reordered.filter(index => fixed.has(index));
  } else {
    result.routes[vehicle.id] = reordered;
  }
}
for (const vehicle of vehicles) {
  if (manual_orders[vehicle.id]?.length) continue;
  const route = result.routes[vehicle.id];
  const deliveryGroups = new Map();
  for (const index of route) {
    const group = stops[index].delivery_group ?? Symbol();
    if (!deliveryGroups.has(group)) deliveryGroups.set(group, []);
    deliveryGroups.get(group).push(index);
  }
  const consecutive = [...deliveryGroups.values()].flat();
  if (consecutive.some((index, position) => index !== route[position])
      && solver.evalRoute(consecutive, vehicle.cap, vehicle.tons).ok) {
    result.routes[vehicle.id] = consecutive;
  }
}
const baselineMs = performance.now() - started;
function describeRoutes(plan = result.routes) { return vehicles.flatMap(vehicle => {
  const route = plan[vehicle.id];
  if (!route.length) return [];
  const evaluation = solver.evalRoute(route, vehicle.cap, vehicle.tons);
  return [{
    vehicle_id: Number(vehicle.id), feasible: evaluation.ok,
    distance_km: evaluation.dist, returning_minute: evaluation.end,
    saisu: evaluation.load, weight: evaluation.kg,
    violations: Object.fromEntries(
      ['late', 'overTime', 'overLoad', 'overKg', 'vehNG'].filter(key => evaluation[key])
        .map(key => [key, evaluation[key]]),
    ),
    stops: evaluation.rows.flatMap(row => stops[row.s].members.map(shipment => ({
      key: shipment.key, kind: shipment.kind,
      ...(stops[row.s].members.length > 1 ? { physical_stop_key: stops[row.s].key } : {}),
      ...(stops[row.s].delivery_group !== undefined ? { shared_window: true } : {}),
      arrival_minute: row.arrive, waiting_minutes: row.wait,
      window_start: stops[row.s].ws, window_end: stops[row.s].we, late: row.late,
      departure_minute: row.arrive + row.wait + options.svcBase + options.svcPer * stops[row.s].sai,
    }))),
  }];
}); }
const routes = describeRoutes();
const freeIndices = new Set(free);
const unassignedIndices = result.left.filter(index => freeIndices.has(index));
const unassigned = unassignedIndices.flatMap(index => stops[index].members.map(shipment => shipment.key));
const warnings = unassignedIndices.flatMap(index => {
  const trials = vehicles.filter(vehicle => vehicle.automatic !== false)
    .map(vehicle => solver.evalRoute([index], vehicle.cap, vehicle.tons));
  const code = !trials.length ? 'no_automatic_vehicle'
    : trials.every(trial => trial.vehNG) ? 'automatic_vehicle_size'
    : trials.every(trial => trial.overLoad) ? 'automatic_overload'
    : trials.every(trial => trial.late) ? 'automatic_delivery_late'
    : trials.every(trial => trial.overTime) ? 'automatic_return_late'
    : trials.every(trial => !trial.ok) ? 'automatic_no_feasible_vehicle'
    : 'automatic_no_feasible_insertion';
  return stops[index].members.map(shipment => ({ key: shipment.key, code }));
});
function comparePair() {
  const pair = comparison_keys.map(key => shipments.findIndex(shipment => shipment.key === key));
  if (pair.some(index => index < 0)) return { combined: null, separate: null };
  const pinnedByShipment = new Map(Object.entries(pinnedShipments)
    .flatMap(([vehicle, indices]) => indices.map(index => [index, vehicle])));
  const allowed = (vehicle, index) => pinnedByShipment.has(index)
    ? pinnedByShipment.get(index) === vehicle.id : vehicle.automatic !== false;
  const evaluate = Solver.make(options, pair.map(index => shipments[index]));
  const sameSite = shipments[pair[0]].physical_group !== undefined &&
    JSON.stringify(shipments[pair[0]].physical_group) === JSON.stringify(shipments[pair[1]].physical_group);
  const [left, right] = pair.map(index => shipments[index]);
  const sharedStop = merge_physical_stops && sameSite ? Solver.make(options, [{
    ...left, sai: left.sai + right.sai, weight: left.weight + right.weight,
    minT: Math.max(left.minT ?? -Infinity, right.minT ?? -Infinity),
    maxT: Math.min(left.maxT ?? Infinity, right.maxT ?? Infinity),
  }]) : null;
  const trials = pair.map((index, position) => vehicles.filter(vehicle => allowed(vehicle, index))
    .flatMap(vehicle => {
      const route = evaluate.evalRoute([position], vehicle.cap, vehicle.tons);
      return route.ok ? [{ vehicle, distance: route.dist }] : [];
    }));
  let combined = null;
  let separate = null;
  for (const vehicle of vehicles.filter(vehicle => pair.every(index => allowed(vehicle, index)))) {
    for (const sequence of sharedStop ? [[0]] : [[0, 1], [1, 0]]) {
      const route = (sharedStop || evaluate).evalRoute(sequence, vehicle.cap, vehicle.tons);
      if (route.ok && (!combined || route.dist < combined.distance_km)) {
        combined = { vehicle_ids: [Number(vehicle.id)], distance_km: route.dist };
      }
    }
  }
  for (const first of trials[0]) for (const second of trials[1]) {
    const distance = first.distance + second.distance;
    if (first.vehicle.id !== second.vehicle.id && (!separate || distance < separate.distance_km)) {
      separate = { vehicle_ids: [Number(first.vehicle.id), Number(second.vehicle.id)], distance_km: distance };
    }
  }
  return { combined, separate };
}
if (preferences === undefined) {
  process.stdout.write(JSON.stringify({ routes, unassigned, warnings,
    ...(comparison_keys.length === 2 ? { comparison: comparePair() } : {}) }));
} else {
  const assisted = { ...result.routes };
  const learningStarted = performance.now();
  const trace = applySequences(solver, assisted, vehicles, stops, preferences);
  const timing_ms = { BASELINE: baselineMs, LEARNING_ASSISTED: performance.now() - learningStarted };
  const advanced = {};
  for (const strategy of new Set(strategies)) {
    const strategyStarted = performance.now();
    const plan = { ...result.routes };
    const decisions = [];
    let learning_trace = [];
    if (['REGULAR_FIRST', 'COMBINED_ADVANCED'].includes(strategy)) decisions.push(...consolidate(solver, plan, vehicles, stops));
    if (['REGIONAL_OPTIMIZATION', 'COMBINED_ADVANCED'].includes(strategy)) decisions.push(...reorder(solver, plan, vehicles, stops, options, 'regional'));
    if (strategy === 'HOME_BOUND') decisions.push(...reorder(solver, plan, vehicles, stops, options, 'home_bound'));
    if (strategy === 'COMBINED_ADVANCED') {
      const candidate = { ...plan };
      const home = reorder(solver, candidate, vehicles, stops, options, 'home_bound');
      for (const change of home) {
        const id = change.vehicle_id;
        if (crossings(candidate[id], stops) <= crossings(plan[id], stops)) {
          plan[id] = candidate[id];
          decisions.push(change);
        } else {
          decisions.push({ vehicle_id: id, reason: 'higher_priority_objective' });
        }
      }
      learning_trace = applySequences(solver, plan, vehicles, stops, preferences,
        (before, after, beforeEvaluation, afterEvaluation) => crossings(after, stops) <= crossings(before, stops)
          && afterEvaluation.end <= beforeEvaluation.end + 1e-6
          && returnDistance(after, afterEvaluation, stops, options)
            <= returnDistance(before, beforeEvaluation, stops, options) + 1e-6);
    }
    advanced[strategy] = { routes: describeRoutes(plan), decisions, learning_trace };
    timing_ms[strategy] = performance.now() - strategyStarted;
  }
  process.stdout.write(JSON.stringify({ routes, unassigned, warnings, assisted_routes: describeRoutes(assisted),
    trace, advanced, fleet: vehicles, timing_ms }));
}
