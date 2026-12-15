// Load test: 100 people take the survey at about the same time (like a class
// opening the link together). Some go back, some switch apps, some quit.
// Their saves follow the same rules as index.html and go to the real Code.gs
// (on fake Google services). Prints how busy the script gets, v1 vs v2.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas, seeded } = require("./gas-mock");

const SAVE_EVERY = 60; // seconds, same as SAVE_EVERY_MS in index.html
const T0 = Date.UTC(2026, 11, 16, 14, 0, 0);

// Makes one person's visit: a list of screen changes with times (in seconds).
function makeVisit(rand, i) {
  const start = rand() * 15 * 60; // everyone starts within 15 minutes
  const secs = () => 4 + Math.exp(Math.log(10) + 0.5 * (rand() * 2 - 1) * 1.5);
  const quitAt = rand() < 0.2 ? 1 + Math.floor(rand() * 10) : null; // 1-10 = quits on that step
  const beaconOnQuit = rand() < 0.85; // some phones just die with no goodbye
  const ev = [];
  let t = start, step = 1;
  ev.push({ t, kind: "start" });
  while (step <= 10) {
    t += secs();
    if (quitAt === step) { if (beaconOnQuit) ev.push({ t, kind: "hide", step }); return { id: "load" + i, ev, quitAt, beaconOnQuit }; }
    if (rand() < 0.08) { ev.push({ t, kind: "hide", step }); t += 5 + rand() * 60; ev.push({ t, kind: "show" }); }
    if (step > 1 && step <= 9 && rand() < 0.07) { ev.push({ t, kind: "screen", step: step - 1, back: true }); t += secs(); ev.push({ t, kind: "screen", step }); }
    step++;
    ev.push({ t, kind: step === 11 ? "submit" : "screen", step });
  }
  return { id: "load" + i, ev, quitAt: null };
}

// Applies the survey's save rules to a visit. Returns the times saves go out.
function saveTimes(visit, v1) {
  const out = [];
  let last = 0, pending = null, finished = false, sentAny = false;
  const send = (t, kind, step) => { out.push({ t, kind, step }); last = t; sentAny = true; pending = null; };
  for (const e of visit.ev) {
    if (pending && pending.t <= e.t) send(pending.t, "progress", pending.step);
    if (e.kind === "start") { send(e.t, "progress", 1); continue; }
    if (e.kind === "submit") { finished = true; send(e.t, "final", 11); continue; }
    if (e.kind === "hide") { send(e.t, "leaving", e.step); continue; }
    if (e.kind === "screen") {
      if (v1 || !sentAny || e.t - last >= SAVE_EVERY) send(e.t, "progress", e.step);
      else if (!pending) pending = { t: last + SAVE_EVERY, step: e.step };
      else pending.step = e.step;
    }
  }
  if (pending && !finished && !visit.quitAt) send(pending.t, "progress", pending.step);
  // A quitter's waiting save still goes out if the page stays open, but only
  // if they left without closing the tab (no beacon). Keep it simple: closing kills it.
  return out;
}

function stepText(step) { return step <= 8 ? "piece " + step + " of 8" : step === 9 ? "about you page" : step === 10 ? "review page" : "submitted"; }

function run(v1) {
  let now = T0;
  const gas = createGas({ random: seeded(99), now: () => now });
  const rand = seeded(2026);
  const people = Array.from({ length: 100 }, (_, i) => makeVisit(rand, i));
  const events = [];
  people.forEach((p) => {
    events.push({ t: p.ev[0].t, person: p, kind: "assign" });
    saveTimes(p, v1).forEach((s, k) => events.push(Object.assign({ person: p, seq: k + 1 }, s)));
  });
  events.sort((a, b) => a.t - b.t || (a.kind === "assign" ? -1 : 1));
  const perMinute = {}, perHour = {};
  const posts = {};
  for (const e of events) {
    now = T0 + e.t * 1000;
    const m = Math.floor(e.t / 60), h = Math.floor(e.t / 3600);
    perMinute[m] = (perMinute[m] || 0) + 1;
    perHour[h] = (perHour[h] || 0) + 1;
    if (e.kind === "assign") { assert.equal(gas.assign(e.person.id).ok, true); continue; }
    posts[e.person.id] = (posts[e.person.id] || 0) + 1;
    const status = e.kind === "final" ? "finished" : "in progress";
    const r = gas.post({ id: e.person.id, seq: e.seq, leaving: e.kind === "leaving" || undefined, fields: { status, furthest_reached: stepText(e.step), last_screen: stepText(e.step) } });
    assert.equal(r.ok, true);
  }
  const counts = people.map((p) => posts[p.id] || 0);
  return {
    gas, people,
    perPerson: counts.reduce((a, b) => a + b, 0) / counts.length,
    maxPerPerson: Math.max(...counts),
    busiestMinute: Math.max(...Object.values(perMinute)),
    busiestHour: Math.max(...Object.values(perHour)),
    total: events.length
  };
}

test("100 people at once: v2 sends far fewer saves, and nothing is lost", () => {
  const v1 = run(true), v2 = run(false);
  const line = (name, r) => console.log(
    `  ${name}: ${r.perPerson.toFixed(2)} saves per person (max ${r.maxPerPerson}), ` +
    `busiest minute ${r.busiestMinute} requests, busiest hour ${r.busiestHour}, total ${r.total}`);
  console.log("\nLoad test, 100 people starting within 15 minutes (requests = Start + saves):");
  line("v1", v1);
  line("v2", v2);

  assert.ok(v2.perPerson <= 5, "about 5 or fewer saves per person");
  assert.ok(v2.busiestMinute < v1.busiestMinute / 2, "the busiest minute is much calmer than v1");

  const rows = v2.gas.allRows();
  assert.equal(rows.length, 100);
  // Pairs stay balanced: every pair has one A and one B.
  const pairs = {};
  rows.forEach((r) => { (pairs[r.pair] = pairs[r.pair] || []).push(r.group); });
  assert.equal(Object.keys(pairs).length, 50);
  Object.values(pairs).forEach((g) => assert.deepEqual(g.sort(), ["A", "B"]));

  // Everyone who finished is saved as finished; quitters show where they stopped.
  v2.people.forEach((p) => {
    const row = v2.gas.rowOf(p.id);
    if (!p.quitAt) { assert.equal(row.status, "finished", p.id); assert.ok(row.finished_at); }
    else {
      assert.equal(row.status, "in progress", p.id);
      if (p.beaconOnQuit) assert.equal(row.last_screen, stepText(p.quitAt), p.id + " quit spot");
    }
  });
  const finished = rows.filter((r) => r.status === "finished").length;
  console.log(`  ${finished} finished, ${100 - finished} quit, 50 pairs, every pair has one A and one B.\n`);
});
