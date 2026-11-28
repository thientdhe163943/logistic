import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import Solver from '../../prototype/solver.js';
import advanced from '../app/shadow_advanced.cjs';

const options = { depotLat: 35, depotLng: 139, start: '08:00', end: '17:00', speed: 30, svcBase: 0, svcPer: 0 };
const regular = { id: '1', category: 'REGULAR', available: true, cap: 2, tons: { tons: 2, kg: 100 } };
const spot = { ...regular, id: '2', category: 'SPOT' };
const stop = (lat, fields = {}) => ({ lat, lng: 139, sai: 1, weight: 25, kind: 'automatic', ...fields });

test('spot consolidation serves the same shipments with a regular truck', () => {
  const stops = [stop(35.01), stop(35.02)];
  const routes = { 1: [0], 2: [1] };
  const decisions = advanced.consolidate(Solver.make(options, stops), routes, [regular, spot], stops);
  assert.equal(decisions[0].reason, 'spot_consolidated');
  assert.deepEqual(routes[1].slice().sort(), [0, 1]);
  assert.deepEqual(routes[2], []);
});

for (const [label, vehicle, fields] of [
  ['weight', { ...regular, tons: { tons: 2, kg: 40 } }, {}],
  ['availability', { ...regular, available: false }, {}],
  ['manual', regular, { kind: 'manual' }],
]) {
  test(`spot fallback preserves service when blocked by ${label}`, () => {
    const stops = [stop(35.01), stop(35.02, fields)];
    const routes = { 1: [0], 2: [1] };
    advanced.consolidate(Solver.make(options, stops), routes, [vehicle, spot], stops);
    assert.deepEqual(routes, { 1: [0], 2: [1] });
  });
}

for (const [label, fields, expected] of [
  ['shorter return', {}, [1, 0]],
  ['delivery window', { we: 484 }, [0, 1]],
  ['fixed stop', { kind: 'fixed' }, [0, 1]],
]) {
  test(`home-bound candidate: ${label}`, () => {
    const stops = [stop(35.01, fields), stop(35.04)];
    const routes = { 1: [0, 1] };
    advanced.reorder(Solver.make(options, stops), routes, [regular], stops, options, 'home_bound');
    assert.deepEqual(routes[1], expected);
  });
}

test('regional candidate reduces crossings without increasing distance', () => {
  const stops = [stop(35.01, { region: 'a' }), stop(35.01, { region: 'b' }), stop(35.01, { region: 'a' })];
  const routes = { 1: [0, 1, 2] };
  const changes = advanced.reorder(Solver.make(options, stops), routes, [{ ...regular, cap: 3 }], stops, options, 'regional');
  assert.equal(changes[0].before_score, 2);
  assert.equal(changes[0].after_score, 1);
});

test('solver bridge reports the changed Learning route alongside the original route', () => {
  const stops = [0, 1].map(index => stop(35.01 + index * 0.01, {
    key: String(index), owner: 'fixture', store_code: String(index),
  }));
  const vehicles = [regular];
  const free = [0, 1];
  const pinned = {};
  const [a, b] = Solver.make(options, stops).solve(vehicles, pinned, free).routes[regular.id];
  const bridge = fileURLToPath(new URL('../app/solver_bridge.cjs', import.meta.url));
  const source = fileURLToPath(new URL('../../prototype/solver.js', import.meta.url));
  const received = JSON.parse(execFileSync(process.execPath, [bridge, source], {
    input: JSON.stringify({ options, stops, vehicles, free, pinned,
      preferences: [{ id: 'fixture', a: ['fixture', String(b)], b: ['fixture', String(a)] }],
      strategies: ['COMBINED_ADVANCED'],
    }),
  }));
  assert.equal(received.trace[0].status, 'applied');
  assert.deepEqual(received.routes[0].stops.map(item => item.key), [String(a), String(b)]);
  assert.deepEqual(received.assisted_routes[0].stops.map(item => item.key), [String(b), String(a)]);
});
