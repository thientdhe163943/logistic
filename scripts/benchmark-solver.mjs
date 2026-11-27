import { performance } from 'node:perf_hooks';
import Solver from '../prototype/solver.js';
import { applySequences } from '../backend/app/shadow_sequence.cjs';

const lines = Array.from({ length: 1000 }, (_, index) => ({
  stop: index % 150,
  saisu: 1 + (index % 3) / 4,
  weight: 4 + index % 9,
}));
const stops = Array.from({ length: 150 }, (_, index) => ({
  lat: 35 + Math.floor(index / 15) * 0.006,
  lng: 136 + (index % 15) * 0.006,
  sai: 0,
  weight: 0,
  owner: 'synthetic',
  store_code: String(index),
  kind: 'automatic',
  maxT: index % 9 === 0 ? 2 : 4,
}));
for (const line of lines) {
  stops[line.stop].sai += line.saisu;
  stops[line.stop].weight += line.weight;
}
const vehicles = Array.from({ length: 20 }, (_, index) => ({
  id: `dev-${index}`,
  cap: 80,
  tons: { tons: index % 4 === 0 ? 2 : 4, kg: 800 },
}));
const options = {
  depotLat: 35, depotLng: 136, road: 1.3, speed: 30,
  start: '07:00', end: '16:00', svcBase: 4, svcPer: 0.2,
};
const started = performance.now();
const solver = Solver.make(options, stops);
const result = solver.solve(vehicles, {}, stops.map((_, index) => index));
const elapsedMs = Math.round(performance.now() - started);
const assigned = Object.values(result.routes).flat();
const preferences = Object.values(result.routes).flatMap(route => route.slice(1).map((stop, i) => ({
  id: `${stop}-${route[i]}`,
  a: ['synthetic', String(stop)],
  b: ['synthetic', String(route[i])],
})));
const distance = routes => vehicles.reduce((total, vehicle) =>
  total + solver.evalRoute(routes[vehicle.id], vehicle.cap, vehicle.tons).dist, 0);
const baselineKm = distance(result.routes);
const assistedRoutes = structuredClone(result.routes);
const shadowStarted = performance.now();
const trace = applySequences(solver, assistedRoutes, vehicles, stops, preferences);
const shadowMs = Math.round(performance.now() - shadowStarted);
const assistedKm = distance(assistedRoutes);
const infeasibleVehicles = vehicles
  .filter(vehicle => !solver.evalRoute(result.routes[vehicle.id], vehicle.cap, vehicle.tons).ok)
  .map(vehicle => vehicle.id);
console.log(JSON.stringify({
  baseline: 'prototype/solver.js',
  lines: lines.length,
  stops: stops.length,
  vehicles: vehicles.length,
  elapsedMs,
  shadowMs,
  baselineKm,
  assistedKm,
  preferences: preferences.length,
  appliedPreferences: trace.filter(item => item.status === 'applied').length,
  preferenceReasons: trace.reduce((counts, item) => ({
    ...counts, [item.reason]: (counts[item.reason] ?? 0) + 1,
  }), {}),
  assignedStops: assigned.length,
  unassignedStops: result.left.length,
  infeasibleVehicles,
}, null, 2));
if (new Set([...assigned, ...result.left]).size !== stops.length
    || assigned.length + result.left.length !== stops.length) {
  throw new Error('Unexpected solver partition');
}
for (const vehicle of vehicles) {
  const before = result.routes[vehicle.id];
  const after = assistedRoutes[vehicle.id];
  if (before.length !== after.length || after.some(stop => !before.includes(stop))
      || !solver.evalRoute(after, vehicle.cap, vehicle.tons).ok) {
    throw new Error(`Invalid assisted route for ${vehicle.id}`);
  }
}
