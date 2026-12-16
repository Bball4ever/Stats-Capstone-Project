// Turns the Google Sheet that your Google Form fills up into one row per person.
//
// How saving works: every time the survey saves, it submits your Google Form once,
// with everything packed into the form's one "data" answer as JSON text. So the Sheet
// gets several rows per person (a save at Start, about once a minute, when they leave,
// and on Submit). This file reads the Sheet's CSV and keeps the right one per person,
// following the same rules the v1 Apps Script used:
//   - the save with the highest seq number wins (saves can arrive out of order)
//   - once someone has finished, they stay finished
//   - started_at, last_update and finished_at come from the save times
// Used by dashboard/index.html, and by the tests in Node.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FormsData = factory();
})(this, function () {
  "use strict";

  const ITEMS = [
    "joke_brother", "story_lighthouse", "poem_rain", "review_umbrella",
    "joke_plant", "story_oak", "poem_dog", "review_alarm"
  ];
  const ITEM_FIELDS = ["label", "rating", "first_rating", "changes", "secs", "visits", "position"];
  const BASE_FIELDS = [
    "id", "group", "pair", "status", "started_at", "last_update", "finished_at",
    "total_secs", "furthest_reached", "last_screen", "item_order",
    "back_count", "back_secs", "review_secs", "review_edits", "ai_use", "age_range"
  ];
  // Same columns, same order, as the v1 Google Sheet.
  const HEADERS = BASE_FIELDS.concat(...ITEMS.map((k) => ITEM_FIELDS.map((f) => k + "_" + f)), ["seq"]);
  // Columns that come from the survey page's "fields". The rest are worked out here.
  const NOT_FROM_PAGE = ["id", "group", "pair", "started_at", "last_update", "finished_at", "seq"];
  const PAGE_FIELDS = HEADERS.filter((h) => NOT_FROM_PAGE.indexOf(h) === -1);

  /** Reads CSV text (like File > Download > CSV from Google Sheets) into rows of cells. */
  function parseCSV(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c !== ""));
  }

  /** Checks one saved answer and returns it as a clean object, or null if it isn't a real save. */
  function parseSubmission(text) {
    let s;
    try { s = JSON.parse(text); } catch (e) { return null; }
    if (!s || typeof s !== "object" || Array.isArray(s)) return null;
    if (typeof s.id !== "string" || !/^[A-Za-z0-9_-]{4,64}$/.test(s.id)) return null;
    const seq = Number(s.seq);
    if (!Number.isInteger(seq) || seq < 1) return null;
    if (!s.fields || typeof s.fields !== "object" || Array.isArray(s.fields)) return null;
    const t = Number(s.t);
    const started = Number(s.started);
    return {
      id: s.id,
      seq,
      group: s.group === "A" || s.group === "B" ? s.group : "",
      t: isFinite(t) && t > 0 ? t : null,
      started: isFinite(started) && started > 0 ? started : null,
      leaving: s.leaving === true,
      fields: s.fields
    };
  }

  function cleanValue(v) {
    if (v === null || v === undefined) return "";
    if (typeof v === "number") return isFinite(v) ? v : "";
    if (typeof v === "boolean") return String(v);
    if (typeof v === "object") return "";
    return String(v).slice(0, 500);
  }
  const iso = (ms) => (ms ? new Date(ms).toISOString() : "");

  /** Combines every save into one row per person (an object with the v1 column names). */
  function merge(submissions) {
    const byId = new Map();
    submissions.forEach((s) => { if (s) (byId.get(s.id) || byId.set(s.id, []).get(s.id)).push(s); });
    const rows = [];
    byId.forEach((subs, id) => {
      subs.sort((a, b) => a.seq - b.seq);
      const done = subs.filter((s) => s.fields.status === "finished");
      // Once finished, always finished: use their newest finished save.
      const best = done.length ? done[done.length - 1] : subs[subs.length - 1];
      const row = {};
      HEADERS.forEach((h) => { row[h] = ""; });
      PAGE_FIELDS.forEach((h) => {
        if (Object.prototype.hasOwnProperty.call(best.fields, h)) row[h] = cleanValue(best.fields[h]);
      });
      const times = subs.map((s) => s.t).filter(Boolean);
      const starts = subs.map((s) => s.started).filter(Boolean);
      const doneTimes = done.map((s) => s.t).filter(Boolean);
      row.id = id;
      row.group = best.group || (subs.find((s) => s.group) || {}).group || "";
      row.pair = "";
      row.status = done.length ? "finished" : (best.fields.status === "finished" ? "finished" : "in progress");
      row.started_at = iso(starts.length ? Math.min(...starts) : times.length ? Math.min(...times) : 0);
      row.last_update = iso(times.length ? Math.max(...times) : 0);
      row.finished_at = iso(doneTimes.length ? Math.min(...doneTimes) : 0);
      row.seq = best.seq;
      rows.push(row);
    });
    rows.sort((a, b) => String(a.started_at).localeCompare(String(b.started_at)));
    return rows;
  }

  /**
   * Reads the CSV from your Google Sheet. The answers are in the column named "data"
   * (the question in your form). Returns { rows, saves, ignored }.
   */
  function fromCSV(text) {
    const grid = parseCSV(text);
    if (!grid.length) return { rows: [], saves: 0, ignored: 0 };
    const head = grid[0].map((h) => h.trim().toLowerCase());
    let col = head.indexOf("data");
    if (col === -1) {
      // Question renamed? Use whichever column holds the saves.
      let bestCount = 0;
      head.forEach((_, i) => {
        const n = grid.slice(1).filter((r) => /^\s*\{/.test(r[i] || "")).length;
        if (n > bestCount) { bestCount = n; col = i; }
      });
    }
    if (col === -1) return { rows: [], saves: 0, ignored: grid.length - 1, error: "Couldn't find the data column in this file." };
    const subs = [];
    let ignored = 0;
    grid.slice(1).forEach((r) => {
      const s = parseSubmission(r[col] || "");
      if (s) subs.push(s); else ignored++;
    });
    return { rows: merge(subs), saves: subs.length, ignored };
  }

  return { ITEMS, ITEM_FIELDS, HEADERS, PAGE_FIELDS, parseCSV, parseSubmission, merge, fromCSV };
});
