import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import Solver from "../../prototype/solver.js";

const options = { depotLat: 35, depotLng: 136, start: "07:00", end: "16:00", speed: 30, road: 1.3, svcBase: 5 };

test("physical stops preserve shipment membership, capacity and manual route boundaries", () => {
  const makeStop = (key, physical_group) => ({
    key, physical_group, kind: "automatic", lat: 35.01, lng: 136, sai: 3, weight: 20,
  });
  const stops = [makeStop("a", ["address", "A"]), makeStop("b", ["address", "A"]),
    makeStop("c", ["address", "B"]), makeStop("d")];
  const vehicles = [1, 2].map(id => ({ id, cap: 30, tons: { tons: 4, kg: 1000 } }));
  const run = (merge, pinned = {}, free = [0, 1, 2, 3], manual_orders = {}, fleet = vehicles, regular_first = false) =>
    JSON.parse(execFileSync(process.execPath, [
      fileURLToPath(new URL("../app/solver_bridge.cjs", import.meta.url)),
      fileURLToPath(new URL("../../prototype/solver.js", import.meta.url)),
    ], { input: JSON.stringify({ options: { ...options, svcPer: 1 }, stops, vehicles: fleet,
      pinned, free, manual_orders, merge_physical_stops: merge, regular_first }) }));
  const separate = run(false).routes[0];
  const grouped = run(true).routes[0];
  assert.equal(grouped.returning_minute, separate.returning_minute - options.svcBase);
  assert.deepEqual(grouped.stops.map(stop => stop.key).sort(), ["a", "b", "c", "d"]);
  assert.equal(grouped.weight, 80);
  assert.equal(grouped.saisu, 12);
  assert.equal(grouped.stops.find(stop => stop.key === "b").physical_stop_key, "a");
  assert.equal(grouped.stops.find(stop => stop.key === "c").physical_stop_key, undefined);
  assert.equal(grouped.stops.find(stop => stop.key === "d").physical_stop_key, undefined);
  const pinned = run(true, { 1: [0], 2: [1] }, []).routes;
  assert.deepEqual(pinned.map(route => route.stops.map(stop => stop.key)), [["a"], ["b"]]);
  const manual = run(true, { 1: [0, 1, 2] }, [], { 1: ["b", "c", "a"] }).routes[0];
  assert.deepEqual(manual.stops.map(stop => stop.key), ["b", "c", "a"]);
  const overloaded = run(true, {}, [0, 1], {}, [{ ...vehicles[0], cap: 5 }]);
  assert.deepEqual(overloaded.unassigned, ["a", "b"]);
  assert.deepEqual(overloaded.warnings, ["a", "b"].map(key => ({ key, code: "automatic_overload" })));
  assert.deepEqual(run(true, { 1: [0], 2: [1] }, []).warnings, []);
  const fleet = [{ ...vehicles[0], cap: 5, category: "REGULAR" }, { ...vehicles[1], category: "LINKER" }];
  const prioritized = run(false, {}, [0, 1, 2, 3], {}, fleet, true);
  assert.deepEqual(prioritized.routes.map(route => [route.vehicle_id, route.stops.length]), [[1, 1], [2, 3]]);
});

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

test("downsizing keeps a weight-feasible vehicle and excludes manual-only vehicles", () => {
  const solver = Solver.make(options, [{ lat: 35.01, lng: 136, sai: 4, weight: 400 }]);
  const vehicles = [
    { id: "manual", cap: 30, tons: { tons: 10, kg: 1000 }, automatic: false },
    { id: "large", cap: 20, tons: { tons: 4, kg: 1000 } },
    { id: "small", cap: 5, tons: { tons: 2, kg: 100 } },
  ];
  assert.deepEqual(solver.solve(vehicles, {}, [0]).routes, { manual: [], large: [0], small: [] });
  assert.deepEqual(solver.solve(vehicles, { manual: [0] }, []).routes.manual, [0]);
});

test("automatic freight is not added to a late pinned route", () => {
  const solver = Solver.make(options, [
    { lat: 35.01, lng: 136, sai: 4, weight: 10, we: 400 },
    { lat: 35.01, lng: 136, sai: 1, weight: 10 },
  ]);
  const vehicle = { id: "truck", cap: 20, tons: { tons: 4, kg: 1000 } };
  assert.deepEqual(solver.solve([vehicle], { truck: [0] }, [1]), { routes: { truck: [0] }, left: [1] });
});
