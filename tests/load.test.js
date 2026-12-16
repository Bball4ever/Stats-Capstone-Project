// Load test: 100 people take the survey at about the same time (like a class opening
// the link together). Some go back, some switch apps, some quit. Their saves follow
// the same rules as index.html and land in a fake Google Form; then the Sheet's CSV
// is read back the way the dashboard does it. Prints v1 vs v2 numbers.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const FD = require("../dashboard/forms-data.js");

const SAVE_EVERY = 60; // seconds, same as SAVE_EVERY_MS in index.html
const T0 = Date.UTC(2026, 11, 16, 14, 0, 0);
const SHEETS_CELL_LIMIT = 50000; // Google Sheets' most characters in one cell

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// One person's visit: a list of screen changes with times (in seconds).
function makeVisit(rand, i) {
  const start = rand() * 15 * 60; // everyone starts within 15 minutes
  const secs = () => 4 + Math.exp(Math.log(10) + 0.5 * (rand() * 2 - 1) * 1.5);
  const quitAt = rand() < 0.2 ? 1 + Math.floor(rand() * 10) : null; // 1-10 = quits on that step
  const beaconOnQuit = rand() < 0.85; // some phones just die with no goodbye
  const group = rand() < 0.5 ? "A" : "B"; // the survey's coin flip
  const ev = [];
  let t = start, step = 1;
  ev.push({ t, kind: "start" });
  while (step <= 10) {
    t += secs();
    if (quitAt === step) { if (beaconOnQuit) ev.push({ t, kind: "hide", step }); break; }
    if (rand() < 0.08) { ev.push({ t, kind: "hide", step }); t += 5 + rand() * 60; ev.push({ t, kind: "show" }); }
    if (step > 1 && step <= 9 && rand() < 0.07) { ev.push({ t, kind: "screen", step: step - 1, back: true }); t += secs(); ev.push({ t, kind: "screen", step }); }
    step++;
    ev.push({ t, kind: step === 11 ? "submit" : "screen", step });
  }
  return { id: "p_load" + String(i).padStart(3, "0"), start, group, ev, quitAt, beaconOnQuit };
}

// Applies the survey's save rules to a visit. Returns the times saves go out.
function saveTimes(visit, v1) {
  const out = [];
  let last = 0, pending = null, sentAny = false;
  const send = (t, kind, step) => { out.push({ t, kind, step }); last = t; sentAny = true; pending = null; };
  for (const e of visit.ev) {
    if (pending && pending.t <= e.t) send(pending.t, "progress", pending.step);
    if (e.kind === "start") { send(e.t, "progress", 1); continue; }
    if (e.kind === "submit") { pending = null; send(e.t, "final", 11); continue; }
    if (e.kind === "hide") { send(e.t, "leaving", e.step); continue; }
    if (e.kind === "screen") {
      if (v1 || !sentAny || e.t - last >= SAVE_EVERY) send(e.t, "progress", e.step);
      else if (!pending) pending = { t: last + SAVE_EVERY, step: e.step };
      else pending.step = e.step;
    }
  }
  return out; // a quitter's waiting save dies with the closed tab
}

const stepText = (step) => (step <= 8 ? "piece " + step + " of 8" : step === 9 ? "about you page" : step === 10 ? "review page" : "submitted");

// A full-size save, like the real page sends (all 72 page fields filled in).
function fullFields(status, step) {
  const f = { status, total_secs: 123.4, furthest_reached: stepText(step), last_screen: stepText(step), item_order: FD.ITEMS.join(" > "),
    back_count: 2, back_secs: 12.3, review_secs: 15.6, review_edits: 1, ai_use: "A few times a month or less", age_range: "Prefer not to say" };
  FD.ITEMS.forEach((k, i) => Object.assign(f, { [k + "_label"]: "Person", [k + "_rating"]: 10, [k + "_first_rating"]: 10, [k + "_changes"]: 3, [k + "_secs"]: 123.4, [k + "_visits"]: 3, [k + "_position"]: i + 1 }));
  return f;
}

function run(v1) {
  const rand = seeded(2026);
  const people = Array.from({ length: 100 }, (_, i) => makeVisit(rand, i));
  const subs = [];
  people.forEach((p) => {
    saveTimes(p, v1).forEach((s, k) => subs.push({
      at: s.t,
      data: JSON.stringify({ v: 2, id: p.id, seq: k + 1, group: p.group, started: T0 + p.start * 1000, t: T0 + s.t * 1000,
        leaving: s.kind === "leaving" || undefined, fields: fullFields(s.kind === "final" ? "finished" : "in progress", s.step) })
    }));
  });
  // Saves reach Google in roughly time order, but not exactly.
  const shuffle = seeded(7);
  subs.forEach((s) => { s.arrive = s.at + shuffle() * 3; });
  subs.sort((a, b) => a.arrive - b.arrive);
  const perMinute = {}, perHour = {};
  subs.forEach((s) => { const m = Math.floor(s.at / 60); perMinute[m] = (perMinute[m] || 0) + 1; perHour[Math.floor(s.at / 3600)] = (perHour[Math.floor(s.at / 3600)] || 0) + 1; });
  const counts = {};
  subs.forEach((s) => { const id = JSON.parse(s.data).id; counts[id] = (counts[id] || 0) + 1; });
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const csv = ["Timestamp,data"].concat(subs.map((s) => q(new Date(T0 + s.arrive * 1000).toISOString()) + "," + q(s.data))).join("\r\n");
  return {
    people, csv,
    perPerson: subs.length / people.length,
    maxPerPerson: Math.max(...Object.values(counts)),
    busiestMinute: Math.max(...Object.values(perMinute)),
    busiestHour: Math.max(...Object.values(perHour)),
    rows: subs.length,
    biggestCell: Math.max(...subs.map((s) => s.data.length))
  };
}

test("100 people at once: v2 adds far fewer rows, and every person comes back out right", () => {
  const v1 = run(true), v2 = run(false);
  const line = (name, r) => console.log(
    `  ${name}: ${r.perPerson.toFixed(2)} saves per person (max ${r.maxPerPerson}), ` +
    `busiest minute ${r.busiestMinute} saves, busiest hour ${r.busiestHour}, ${r.rows} rows in the Sheet`);
  console.log("\nLoad test, 100 people starting within 15 minutes:");
  line("v1 rules", v1);
  line("v2 rules", v2);

  assert.ok(v2.perPerson <= 5, "about 5 or fewer saves per person");
  assert.ok(v2.busiestMinute < v1.busiestMinute / 2, "the busiest minute is much calmer than v1");
  assert.ok(v2.biggestCell < SHEETS_CELL_LIMIT / 5, `biggest save ${v2.biggestCell} characters fits easily in one Sheet cell`);

  const r = FD.fromCSV(v2.csv);
  assert.equal(r.ignored, 0);
  assert.equal(r.rows.length, 100);
  v2.people.forEach((p) => {
    const row = r.rows.find((x) => x.id === p.id);
    assert.equal(row.group, p.group, p.id);
    assert.equal(row.started_at, new Date(T0 + p.start * 1000).toISOString(), p.id);
    if (!p.quitAt) { assert.equal(row.status, "finished", p.id); assert.ok(row.finished_at, p.id); }
    else {
      assert.equal(row.status, "in progress", p.id);
      assert.equal(row.finished_at, "", p.id);
      if (p.beaconOnQuit) assert.equal(row.last_screen, stepText(p.quitAt), p.id + " quit spot");
    }
  });
  const finished = r.rows.filter((x) => x.status === "finished").length;
  const a = r.rows.filter((x) => x.group === "A").length;
  console.log(`  ${finished} finished, ${100 - finished} quit. Coin flips gave ${a} in Group A and ${100 - a} in Group B.`);
  console.log(`  Biggest single save: ${v2.biggestCell} characters (a Sheet cell holds ${SHEETS_CELL_LIMIT}).\n`);
});
