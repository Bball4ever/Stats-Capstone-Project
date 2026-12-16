// Tests for dashboard/forms-data.js: turning the Google Sheet's rows (several saves
// per person) into one row per person, with the same rules the v1 Apps Script used.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const FD = require("../dashboard/forms-data.js");

const T = Date.UTC(2026, 11, 16, 15, 0, 0);
const save = (o) => Object.assign({ v: 2, id: "p_abc123", seq: 1, group: "A", started: T, t: T, fields: { status: "in progress" } }, o);
const sub = (o) => FD.parseSubmission(JSON.stringify(save(o)));
const csvOf = (saves, extraRows) => {
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  return ["Timestamp,data"].concat(saves.map((s) => q("12/16/2026 10:00:00") + "," + q(JSON.stringify(s))), extraRows || []).join("\r\n") + "\r\n";
};

test("columns are exactly the v1 Sheet's columns", () => {
  assert.equal(FD.HEADERS.length, 17 + 8 * 7 + 1);
  assert.deepEqual(FD.HEADERS.slice(0, 7), ["id", "group", "pair", "status", "started_at", "last_update", "finished_at"]);
  assert.equal(FD.HEADERS[17], "joke_brother_label");
  assert.equal(FD.HEADERS[FD.HEADERS.length - 1], "seq");
});

test("CSV reading handles quotes, commas, line breaks, CRLF and a BOM", () => {
  const rows = FD.parseCSV('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n"line1\nline2",3\n\n');
  assert.deepEqual(rows, [["a", "b"], ["x, y", 'say "hi"'], ["line1\nline2", "3"]]);
});

test("only real saves are accepted", () => {
  assert.equal(FD.parseSubmission("not json"), null);
  assert.equal(FD.parseSubmission("[1,2]"), null);
  assert.equal(FD.parseSubmission(JSON.stringify(save({ id: "" }))), null);
  assert.equal(FD.parseSubmission(JSON.stringify(save({ id: "<script>" }))), null);
  assert.equal(FD.parseSubmission(JSON.stringify(save({ seq: 0 }))), null);
  assert.equal(FD.parseSubmission(JSON.stringify(save({ seq: 1.5 }))), null);
  assert.equal(FD.parseSubmission(JSON.stringify(save({ fields: [] }))), null);
  assert.equal(FD.parseSubmission(JSON.stringify(save({ group: "C" }))).group, "");
  assert.equal(FD.parseSubmission(JSON.stringify(save({}))).id, "p_abc123");
});

test("the newest save (highest seq) wins, whatever order the rows are in", () => {
  const rows = FD.merge([
    sub({ seq: 3, t: T + 3000, fields: { status: "in progress", last_screen: "piece 3 of 8 (poem_dog)", back_count: 2 } }),
    sub({ seq: 1, t: T + 1000, fields: { status: "in progress", last_screen: "piece 1 of 8 (joke_plant)", back_count: 0 } }),
    sub({ seq: 2, t: T + 2000, fields: { status: "in progress", last_screen: "piece 2 of 8 (story_oak)", back_count: 1 } }),
    sub({ seq: 3, t: T + 3000, fields: { status: "in progress", last_screen: "piece 3 of 8 (poem_dog)", back_count: 2 } }) // duplicate
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].last_screen, "piece 3 of 8 (poem_dog)");
  assert.equal(rows[0].back_count, 2);
  assert.equal(rows[0].seq, 3);
  assert.equal(rows[0].started_at, new Date(T).toISOString());
  assert.equal(rows[0].last_update, new Date(T + 3000).toISOString());
  assert.equal(rows[0].finished_at, "");
  assert.equal(rows[0].status, "in progress");
  assert.equal(rows[0].pair, "");
});

test("finished never goes back to in progress, and finished_at is the first finish", () => {
  const rows = FD.merge([
    sub({ seq: 1, t: T, fields: { status: "in progress" } }),
    sub({ seq: 4, t: T + 90000, fields: { status: "finished", joke_brother_rating: 7 } }),
    sub({ seq: 5, t: T + 95000, fields: { status: "in progress", joke_brother_rating: 2 } }),
    sub({ seq: 4, t: T + 91000, fields: { status: "finished", joke_brother_rating: 7 } }) // the retry of the same final save
  ]);
  assert.equal(rows[0].status, "finished");
  assert.equal(rows[0].joke_brother_rating, 7, "the finished answers are kept");
  assert.equal(rows[0].finished_at, new Date(T + 90000).toISOString());
  assert.equal(rows[0].last_update, new Date(T + 95000).toISOString());
});

test("only real columns are kept, and odd values are cleaned up", () => {
  const rows = FD.merge([sub({ fields: { status: "in progress", evil: "x", id: "hacked", group: "B", started_at: "1999", seq: 999, ai_use: { a: 1 }, last_screen: "x".repeat(900), total_secs: 12.5, back_count: Infinity } })]);
  const r = rows[0];
  assert.ok(!("evil" in r));
  assert.equal(r.id, "p_abc123", "the page's fields can't change the id");
  assert.equal(r.group, "A", "or the group");
  assert.equal(r.started_at, new Date(T).toISOString(), "or the start time");
  assert.equal(r.seq, 1, "or seq");
  assert.equal(r.ai_use, "");
  assert.equal(r.last_screen.length, 500);
  assert.equal(r.total_secs, 12.5);
  assert.equal(r.back_count, "");
  assert.deepEqual(Object.keys(r), FD.HEADERS);
});

test("people are kept apart, and old saves without a start time still get one", () => {
  const rows = FD.merge([
    sub({ id: "p_two222", seq: 1, started: undefined, t: T + 5000, group: "B" }),
    sub({ id: "p_two222", seq: 2, started: undefined, t: T + 9000, group: "B" }),
    sub({ id: "p_one111", seq: 1, t: T })
  ]);
  assert.deepEqual(rows.map((r) => r.id), ["p_one111", "p_two222"], "sorted by start time");
  assert.equal(rows[1].started_at, new Date(T + 5000).toISOString());
  assert.equal(rows[1].group, "B");
});

test("reading the Sheet's CSV: finds the data column and skips junk rows", () => {
  const csv = csvOf(
    [save({ seq: 1 }), save({ seq: 2, fields: { status: "finished" } }), save({ id: "p_other99", group: "B" })],
    ['"12/16/2026 10:00:00",test', '"12/16/2026 10:00:01",', '"12/16/2026 10:00:02","{""id"":""bad id!"",""seq"":1,""fields"":{}}"']
  );
  const r = FD.fromCSV(csv);
  assert.equal(r.saves, 3);
  assert.equal(r.ignored, 3, "the 'test' row from making the form, a blank, and a fake");
  assert.equal(r.rows.length, 2);
  assert.equal(r.rows.find((x) => x.id === "p_abc123").status, "finished");

  // If the question was renamed, it still finds the column with the saves.
  const renamed = csv.replace("Timestamp,data", "Timestamp,Survey answers");
  assert.equal(FD.fromCSV(renamed).rows.length, 2);
  // A file that isn't from the form at all.
  assert.equal(FD.fromCSV("a,b\n1,2\n").saves, 0);
  assert.equal(FD.fromCSV("").rows.length, 0);
});

test("pasting straight from Google Sheets (Ctrl+A, Ctrl+C) works, however it was copied", () => {
  const saves = [save({ seq: 1 }), save({ seq: 2, t: T + 60000, fields: { status: "finished", ai_use: "Never" } }), save({ id: "p_other99", group: "B" })];
  const json = saves.map((sv) => JSON.stringify(sv));
  const quoted = (x) => '"' + x.replace(/"/g, '""') + '"';
  const check = (text, what) => {
    const r = FD.fromText(text);
    assert.equal(r.saves, 3, what + ": saves");
    assert.equal(r.rows.length, 2, what + ": people");
    const p = r.rows.find((x) => x.id === "p_abc123");
    assert.equal(p.status, "finished", what);
    assert.equal(p.ai_use, "Never", what);
    assert.equal(r.ignored, 0, what + ": nothing skipped");
  };
  // Whole sheet with the header row, tabs between cells (how Sheets copies).
  check("Timestamp\tdata\n" + json.map((j) => "12/16/2026 10:00:00\t" + j).join("\n") + "\n", "whole sheet, plain cells");
  // Same, but Sheets wrapped each answer in quotes and doubled the quote marks inside.
  check("Timestamp\tdata\r\n" + json.map((j) => "12/16/2026 10:00:00\t" + quoted(j)).join("\r\n"), "whole sheet, quoted cells");
  // Just the data column, no header.
  check(json.join("\n"), "data column only");
  // Answers with empty-string values, like an unanswered question ("ai_use":"").
  const blank = JSON.stringify(save({ id: "p_blank77", fields: { status: "in progress", ai_use: "", age_range: "" } }));
  assert.equal(FD.fromText("Timestamp\tdata\n12/16/2026\t" + blank + "\n").rows[0].ai_use, "");
  assert.equal(FD.fromText("Timestamp\tdata\n12/16/2026\t" + quoted(blank) + "\n").rows[0].ai_use, "");
  // Something mangled the cells (all quotes doubled, cells run together): still found.
  check(json.map((j) => "x " + j.replace(/"/g, '""') + " y").join(" "), "mangled copy");
  // Junk only.
  assert.equal(FD.fromText("hello\tworld\n").saves, 0);
  assert.equal(FD.fromText("").saves, 0);
});
