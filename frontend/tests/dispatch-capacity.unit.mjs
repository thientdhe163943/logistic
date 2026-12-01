import assert from 'node:assert/strict';
import test from 'node:test';
import { capacityBand } from '../src/domain/dispatch-capacity.ts';

test('dispatch capacity uses the specified inclusive and exclusive thresholds', () => {
  assert.deepEqual([undefined, 79.99, 80, 99.49, 99.5, 100, 100.01].map(capacityBand),
    ['normal', 'normal', 'warning', 'warning', 'full', 'full', 'overload']);
});
