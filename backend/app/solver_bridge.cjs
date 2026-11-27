const fs = require('node:fs');
const Solver = require(process.argv[2]);
const { applySequences } = require('./shadow_sequence.cjs');
const { consolidate, reorder, crossings, returnDistance } = require('./shadow_advanced.cjs');
const { options, stops, vehicles, pinned, free, preferences, strategies = [] } = JSON.parse(fs.readFileSync(0, 'utf8'));
const started = performance.now();
const solver = Solver.make(options, stops);
const result = solver.solve(vehicles, pinned, free);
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
    stops: evaluation.rows.map(row => ({
      key: stops[row.s].key, kind: stops[row.s].kind,
      arrival_minute: row.arrive, waiting_minutes: row.wait,
      departure_minute: row.arrive + row.wait + options.svcBase + options.svcPer * stops[row.s].sai,
    })),
  }];
}); }
const routes = describeRoutes();
const unassigned = result.left.map(index => stops[index].key);
if (preferences === undefined) {
  process.stdout.write(JSON.stringify({ routes, unassigned }));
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
  process.stdout.write(JSON.stringify({ routes, unassigned, assisted_routes: describeRoutes(assisted),
    trace, advanced, fleet: vehicles, timing_ms }));
}
