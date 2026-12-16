// Turns the Google Sheet that your Google Form fills up into one row per person.
// It reads either the Sheet's CSV download or text copied and pasted out of the Sheet.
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

  /**
   * Reads CSV text (File > Download > CSV) or text copied straight out of Google Sheets
   * (which uses tabs between cells) into rows of cells. A quote mark only starts a
   * quoted cell at the very beginning of a cell, so the quote marks inside the saved
   * answers are kept as they are.
   */
  function parseCSV(text, delim) {
    text = String(text || "").replace(/^\uFEFF/, "");
    delim = delim || ",";
    const rows = [];
    let row = [], cell = "", q = false, quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"' && cell === "" && !quoted) { q = true; quoted = true; }
      else if (c === delim) { row.push(cell); cell = ""; quoted = false; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = ""; quoted = false;
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c !== ""));
  }

  // Last resort for oddly copied text: finds every {...} that starts like a save.
  function scanForSaves(text) {
    const found = [];
    let i = text.indexOf('{"v":');
    while (i !== -1) {
      let depth = 0, inStr = false, end = -1;
      for (let j = i; j < text.length; j++) {
        const c = text[j];
        if (inStr) { if (c === "\\") j++; else if (c === '"') inStr = false; }
        else if (c === '"') inStr = true;
        else if (c === "{") depth++;
        else if (c === "}" && --depth === 0) { end = j; break; }
      }
      if (end === -1) break;
      found.push(text.slice(i, end + 1));
      i = text.indexOf('{"v":', end + 1);
    }
    return found;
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
   * Reads your answers from either the Sheet's CSV download or text copied out of the
   * Sheet (Ctrl+A, Ctrl+C). It doesn't matter which columns you copy or whether the
   * header row is included: every cell that holds a real save is used.
   * Returns { rows, saves, ignored }.
   */
  function fromText(text) {
    text = String(text || "");
    const firstLine = text.split(/\r?\n/, 1)[0];
    const delim = text.indexOf("\t") !== -1 && (firstLine.indexOf("\t") !== -1 || firstLine.indexOf(",") === -1) ? "\t" : ",";
    const grid = parseCSV(text, delim);
    const subs = [];
    let ignored = 0;
    grid.forEach((r, i) => {
      let any = false;
      r.forEach((cell) => {
        if (!/^\s*\{/.test(cell)) return;
        const sv = parseSubmission(cell.trim());
        if (sv) { subs.push(sv); any = true; }
      });
      const isHeader = i === 0 && r.some((c) => /^\s*(timestamp|data)\s*$/i.test(c));
      if (!any && !isHeader) ignored++;
    });
    if (!subs.length) {
      // Copied in some other way? Look for saves anywhere in the text,
      // including copies where every quote mark got doubled.
      [text, text.replace(/""/g, '"')].some((t) => {
        scanForSaves(t).forEach((x) => { const sv = parseSubmission(x); if (sv) subs.push(sv); });
        return subs.length > 0;
      });
      if (subs.length) ignored = 0;
    }
    return { rows: merge(subs), saves: subs.length, ignored };
  }

  return { ITEMS, ITEM_FIELDS, HEADERS, PAGE_FIELDS, parseCSV, parseSubmission, merge, fromText, fromCSV: fromText };
});
