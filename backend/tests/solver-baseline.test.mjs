import assert from "node:assert/strict";
import test from "node:test";
import Solver from "../../prototype/solver.js";

const options = { depotLat: 35, depotLng: 136, start: "07:00", end: "16:00", speed: 30, road: 1.3, svcBase: 5 };

test("prototype baseline retains a pinned stop and exposes unassigned stops", () => {
  const stops = [
    { lat: 35.01, lng: 136, sai: 2, weight: 10, maxT: 2, ws: 450 },
    { lat: 35.02, lng: 136, sai: 4, weight: 200, maxT: 2 },
    { lat: null, lng: null, sai: 1 },
  ];
  const solver = Solver.make(options, stops);
  const small = { id: "small", cap: 5, tons: { tons: 2, kg: 100 } };
  const large = { id: "large", cap: 20, tons: { tons: 4, kg: 1000 } };
  const result = solver.solve([small, large], { small: [0] }, [1, 2]);
  assert.deepEqual(result, { routes: { small: [0], large: [] }, left: [1, 2] });
  assert.ok(solver.evalRoute([0], small.cap, small.tons).wait > 0);
  assert.equal(solver.evalRoute([1], small.cap, small.tons).overKg, true);
  assert.equal(solver.evalRoute([1], large.cap, large.tons).vehNG, 1);
});
