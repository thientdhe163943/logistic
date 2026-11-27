import { test } from 'node:test';
import assert from 'node:assert/strict';
import solver from '../../prototype/solver.js';
import sequence from '../app/shadow_sequence.cjs';

const options = { depotLat: 35, depotLng: 139, start: '08:00', end: '17:00', speed: 30 };
const vehicles = [{ id: '1', cap: 10, tons: { tons: 2, kg: 100 } }];
const preference = { id: 'test', a: ['ace', 'A'], b: ['ace', 'B'] };

for (const [variant, expected] of [
  ['automatic', 'applied'], ['manual', 'protected_stop'], ['time', 'route_constraint'], ['duplicate', 'ambiguous_stops'],
]) {
  test(`shadow adjacent swap: ${variant}`, () => {
    const stops = [
      { owner: 'ace', store_code: 'B', lat: 35, lng: 139, sai: 1, kind: variant === 'manual' ? 'manual' : 'automatic',
        ...(variant === 'time' ? { we: 481 } : {}) },
      { owner: 'ace', store_code: 'A', lat: 35.04, lng: 139, sai: 1, kind: 'automatic' },
    ];
    if (variant === 'duplicate') stops.push({ ...stops[1] });
    const routes = { 1: [0, 1] };
    const trace = sequence.applySequences(solver.make(options, stops), routes, vehicles, stops, [preference])[0];
    assert.equal(expected === 'applied' ? trace.status : trace.reason, expected);
    assert.deepEqual(routes[1], expected === 'applied' ? [1, 0] : [0, 1]);
  });
}

test('shadow relocates a nonadjacent destination on the same route', () => {
  const stops = ['B', 'C', 'A'].map(store_code => ({
    owner: 'ace', store_code, lat: 35, lng: 139, sai: 1, kind: 'automatic',
  }));
  const routes = { 1: [0, 1, 2] };
  const [decision] = sequence.applySequences(solver.make(options, stops), routes, vehicles, stops, [preference]);
  assert.equal(decision.reason, 'feasible_relocation');
  assert.deepEqual(routes[1], [1, 2, 0]);
});
