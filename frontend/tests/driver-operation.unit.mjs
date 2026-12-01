import assert from 'node:assert/strict';
import { test } from 'node:test';
import { routeActivities } from '../src/domain/driver-operation.ts';

test('shows one unloading interval for expanded shipment records at a physical stop', () => {
  const arrival = { arrival_minute: 430, waiting_minutes: 5, departure_minute: 450, physical_stop_key: 'A' };
  const activities = routeActivities(420, 460, [{ ...arrival, key: 'A' }, { ...arrival, key: 'B' }]);
  assert.deepEqual(activities.map(activity => activity.kind), ['drive', 'wait', 'unload', 'return']);
});

test('splits the solver timestamps and preserves total planned duration', () => {
  const result = routeActivities(420, 570, [
    { key: 'A', arrival_minute: 450, waiting_minutes: 15, departure_minute: 495 },
    { key: 'B', arrival_minute: 510, waiting_minutes: 0, departure_minute: 525 },
  ]);
  assert.deepEqual(result.map(item => [item.kind, item.to - item.from]), [
    ['drive', 30], ['wait', 15], ['unload', 30], ['drive', 15], ['unload', 15], ['return', 45],
  ]);
  assert.equal(result.reduce((total, item) => total + item.to - item.from, 0), 150);
});

test('does not draw a schedule from missing or inconsistent evaluation data', () => {
  assert.equal(routeActivities(420, 450, [{ key: 'A', arrival_minute: 430 }]), undefined);
  assert.equal(routeActivities(420, 450, [
    { key: 'A', arrival_minute: 430, waiting_minutes: 5, departure_minute: 460 },
  ]), undefined);
});
