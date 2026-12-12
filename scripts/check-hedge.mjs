// Self-check for the hedged model race. Run: npm run check
import assert from "node:assert/strict";
import { firstSuccess } from "../src/lib/hedge.ts";

const wait = (ms, value, fail) => (signal) =>
  new Promise((res, rej) => {
    const t = setTimeout(() => (fail ? rej(new Error(value)) : res(value)), ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      rej(new Error("aborted"));
    });
  });

const t0 = Date.now();
const elapsed = () => Date.now() - t0;

// 1. Fast primary wins, backup never starts.
let started = [];
const track = (name, fn) => ({ name, run: (s) => (started.push(name), fn(s)) });
assert.equal(await firstSuccess([track("a", wait(10, "A")), track("b", wait(10, "B"))], 100, 1000), "A");
assert.deepEqual(started, ["a"]);

// 2. Slow primary: backup is hedged in after hedgeMs and wins; primary gets aborted.
started = [];
let aborted = false;
const slow = { name: "slow", run: (s) => (s.addEventListener("abort", () => (aborted = true)), wait(500, "SLOW")(s)) };
let start = elapsed();
assert.equal(await firstSuccess([slow, track("fast", wait(20, "FAST"))], 50, 1000), "FAST");
assert.ok(elapsed() - start < 200, "hedge kicked in early");
assert.ok(aborted, "loser aborted");

// 3. Primary errors immediately: next starts without waiting for the hedge delay.
start = elapsed();
assert.equal(await firstSuccess([{ name: "x", run: wait(5, "503", true) }, { name: "y", run: wait(5, "Y") }], 10_000, 1000), "Y");
assert.ok(elapsed() - start < 200);

// 4. All fail: rejects with the last error, reports each failure.
const errs = [];
await assert.rejects(
  firstSuccess([{ name: "p", run: wait(5, "e1", true) }, { name: "q", run: wait(5, "e2", true) }], 50, 1000, (n) => errs.push(n)),
  /e2/,
);
assert.deepEqual(errs, ["p", "q"]);

// 5. Earlier attempt still running when the last one fails: keep waiting for it.
assert.equal(await firstSuccess([{ name: "s", run: wait(80, "S") }, { name: "f", run: wait(5, "x", true) }], 10, 1000), "S");

// 6. Deadline: nothing answers in time -> rejects with an abort-style error.
await assert.rejects(firstSuccess([{ name: "z", run: wait(500, "Z") }], 1000, 60), /aborted/);

console.log("hedge checks passed");
