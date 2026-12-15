// Tests for Code.gs (the Google Apps Script), run in Node with fake Google services.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas, seeded } = require("./gas-mock");

function started(gas, id) {
  const r = gas.assign(id);
  assert.equal(r.ok, true);
  return r;
}

test("pairs: every 2 people get one A and one B, in pair order", () => {
  const gas = createGas({ random: seeded(1) });
  const got = [];
  for (let i = 0; i < 40; i++) got.push(started(gas, "p" + i));
  for (let pair = 1; pair <= 20; pair++) {
    const members = got.filter((g) => g.pair === pair).map((g) => g.group).sort();
    assert.deepEqual(members, ["A", "B"], "pair " + pair);
  }
  assert.equal(gas.allRows().length, 40);
});

test("pairs: which person in the pair gets A is random (about half the time)", () => {
  const gas = createGas({ random: seeded(7) });
  let firstIsA = 0;
  for (let i = 0; i < 400; i++) {
    const r = started(gas, "p" + i);
    if (i % 2 === 0 && r.group === "A") firstIsA++;
  }
  // 200 coin flips: anything from 70 to 130 is fine (a fair coin is outside this < 1 in 10,000 times)
  assert.ok(firstIsA > 70 && firstIsA < 130, "first-is-A count " + firstIsA);
});

test("same id asking twice gets the same group and doesn't use up a spot", () => {
  const gas = createGas({ random: seeded(2) });
  const a = started(gas, "x1");
  const again = started(gas, "x1");
  assert.deepEqual(again, a);
  assert.equal(gas.props.count, "1");
  const b = started(gas, "x2");
  assert.equal(b.pair, 1);
  assert.notEqual(b.group, a.group);
  assert.equal(gas.allRows().length, 2);
});

test("missing id is refused", () => {
  const gas = createGas();
  assert.deepEqual(gas.assign(""), { ok: false, error: "missing id" });
  assert.equal(gas.get({}).ok, true); // plain GET just says it's running
});

test("new row starts as 'started' with seq 0 and timestamps", () => {
  const gas = createGas({ now: () => Date.UTC(2026, 0, 5, 12) });
  started(gas, "s1");
  const row = gas.rowOf("s1");
  assert.equal(row.status, "started");
  assert.equal(row.seq, 0);
  assert.equal(new Date(row.started_at).toISOString(), "2026-01-05T12:00:00.000Z");
  assert.equal(row.finished_at, "");
});

test("seq: an older save arriving late is ignored", () => {
  const gas = createGas();
  started(gas, "s1");
  assert.deepEqual(gas.post({ id: "s1", seq: 3, fields: { status: "in progress", last_screen: "piece 3 of 8 (poem_dog)", back_count: 2 } }), { ok: true });
  assert.deepEqual(gas.post({ id: "s1", seq: 2, fields: { status: "in progress", last_screen: "piece 2 of 8 (joke_plant)", back_count: 1 } }), { ok: true, skipped: true });
  assert.deepEqual(gas.post({ id: "s1", seq: 3, fields: { last_screen: "dupe" } }), { ok: true, skipped: true });
  const row = gas.rowOf("s1");
  assert.equal(row.last_screen, "piece 3 of 8 (poem_dog)");
  assert.equal(row.back_count, 2);
  assert.equal(row.seq, 3);
});

test("finished never goes back to in progress, and finished_at is set once", () => {
  let t = Date.UTC(2026, 0, 5, 12);
  const gas = createGas({ now: () => t });
  started(gas, "f1");
  t += 60e3;
  gas.post({ id: "f1", seq: 5, fields: { status: "finished", joke_brother_rating: 7 } });
  const first = gas.rowOf("f1").finished_at;
  assert.equal(new Date(first).toISOString(), "2026-01-05T12:01:00.000Z");
  t += 60e3;
  // a late "leaving" beacon with a higher seq (e.g. tab hidden right after Submit)
  gas.post({ id: "f1", seq: 6, leaving: true, fields: { status: "in progress", joke_brother_rating: 7 } });
  const row = gas.rowOf("f1");
  assert.equal(row.status, "finished");
  assert.equal(row.finished_at, first);
  t += 60e3;
  gas.post({ id: "f1", seq: 7, fields: { status: "finished" } });
  assert.equal(gas.rowOf("f1").finished_at, first);
});

test("the page can't overwrite id, group, pair, started_at, last_update, finished_at or seq", () => {
  const gas = createGas({ random: seeded(3) });
  const a = started(gas, "g1");
  const before = gas.rowOf("g1");
  gas.post({
    id: "g1", seq: 1,
    fields: { id: "hacked", group: a.group === "A" ? "B" : "A", pair: 99, started_at: "1999-01-01", last_update: "1999-01-01", finished_at: "1999-01-01", seq: 1000, status: "in progress" }
  });
  const row = gas.rowOf("g1");
  assert.equal(row.id, "g1");
  assert.equal(row.group, a.group);
  assert.equal(row.pair, a.pair);
  assert.equal(String(row.started_at), String(before.started_at));
  assert.notEqual(String(row.last_update), "1999-01-01");
  assert.equal(row.finished_at, "");
  assert.equal(row.seq, 1);
});

test("unknown fields are ignored and only real columns are saved", () => {
  const gas = createGas();
  started(gas, "u1");
  gas.post({ id: "u1", seq: 1, fields: { status: "in progress", evil_column: "x", ai_use: "Every day" } });
  const row = gas.rowOf("u1");
  assert.equal(row.ai_use, "Every day");
  assert.ok(!("evil_column" in row));
  assert.equal(gas.sheets.Responses.rows[1].length, gas.headers().length);
});

test("text that looks like a formula is saved as plain text, and long text is cut short", () => {
  const gas = createGas();
  started(gas, "h1");
  gas.post({ id: "h1", seq: 1, fields: { ai_use: "=IMPORTXML(\"http://x\")", age_range: "+1", last_screen: "x".repeat(2000), back_count: -1, total_secs: 12.5 } });
  const row = gas.rowOf("h1");
  assert.equal(row.ai_use, "'=IMPORTXML(\"http://x\")");
  assert.equal(row.age_range, "+1"); // a plain number is left alone
  assert.equal(row.last_screen.length, 500);
  assert.equal(row.back_count, -1);
  assert.equal(row.total_secs, 12.5);
});

test("saves for an unknown id or bad JSON are refused", () => {
  const gas = createGas();
  assert.deepEqual(gas.post({ id: "nobody", seq: 1, fields: {} }), { ok: false, error: "unknown id" });
  assert.deepEqual(gas.post("not json"), { ok: false, error: "bad data" });
});

test("dashboard: no password set up yet, wrong password, right password", () => {
  const gas = createGas();
  started(gas, "d1");
  gas.post({ id: "d1", seq: 1, fields: { status: "in progress", ai_use: "Never" } });
  assert.equal(gas.post({ action: "data", key: "anything" }).ok, false);
  gas.call("setup");
  const key = gas.props.DASHBOARD_KEY;
  assert.match(key, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  assert.ok(gas.logs.some((l) => l.includes(key)), "setup() shows the password in the log");
  assert.deepEqual(gas.post({ action: "data", key: "wrong" }), { ok: false, error: "wrong password" });
  assert.deepEqual(gas.post({ action: "data" }), { ok: false, error: "wrong password" });
  const ok = gas.post({ action: "data", key });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.headers, gas.headers());
  assert.equal(ok.rows.length, 1);
  assert.equal(ok.rows[0][0], "d1");
  assert.equal(ok.rows[0][ok.headers.indexOf("ai_use")], "Never");
});

test("setup() is safe to run twice, and newDashboardPassword() changes it", () => {
  const gas = createGas();
  gas.call("setup");
  const k1 = gas.props.DASHBOARD_KEY;
  gas.call("setup");
  assert.equal(gas.props.DASHBOARD_KEY, k1);
  assert.equal(gas.sheets.Responses.rows.length, 1, "header row only");
  assert.deepEqual(Array.from(gas.sheets.Responses.rows[0]), gas.headers());
  const k2 = gas.call("newDashboardPassword");
  assert.notEqual(k2, k1);
  assert.equal(gas.post({ action: "data", key: k1 }).ok, false);
  assert.equal(gas.post({ action: "data", key: k2 }).ok, true);
});

test("resetCounter() starts pairs again at pair 1", () => {
  const gas = createGas();
  started(gas, "r1"); started(gas, "r2"); started(gas, "r3");
  gas.call("resetCounter");
  assert.equal(started(gas, "r4").pair, 1);
});

test("columns match v1 exactly", () => {
  const gas = createGas();
  const h = gas.headers();
  assert.equal(h.length, 17 + 8 * 7 + 1);
  assert.deepEqual(h.slice(0, 4), ["id", "group", "pair", "status"]);
  assert.equal(h[17], "joke_brother_label");
  assert.equal(h[h.length - 1], "seq");
});
