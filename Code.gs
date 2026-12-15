/**
 * Quick Rating Survey: Google Apps Script for the Stats Capstone Project (v2).
 *
 * What it does:
 *   1. Hands out groups in random pairs. Every 2 people who start get one A
 *      and one B, and which of the two gets A is random.
 *   2. Saves each person's answers and tracking data as one row in this Sheet,
 *      updating the row as they go (so you can see where people quit).
 *   3. NEW in v2: sends all the rows to the dashboard, but only when the
 *      dashboard gives the right password. Nobody else can read your data.
 *
 * Paste this into Extensions > Apps Script in your Google Sheet, run setup()
 * once, then deploy it as a web app (see README.md for the exact steps).
 */

const SHEET_NAME = "Responses";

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
// The survey page is never allowed to overwrite these.
const SERVER_ONLY = ["id", "group", "pair", "started_at", "last_update", "finished_at", "seq"];

function headers_() {
  const h = BASE_FIELDS.slice();
  ITEMS.forEach(function (item) {
    ITEM_FIELDS.forEach(function (f) { h.push(item + "_" + f); });
  });
  h.push("seq");
  return h;
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers_());
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return 0;
}

/** GET: hands out a group. Called once when someone taps Start. */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === "assign") return json_(assign_(p.id));
  return json_({ ok: true, message: "The survey script is running." });
}

function assign_(id) {
  if (!id) return { ok: false, error: "missing id" };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_();

    // Same person asking twice (double tap, slow internet): give the same group back.
    const existing = findRow_(sh, id);
    if (existing) {
      const v = sh.getRange(existing, 1, 1, 3).getValues()[0];
      return { ok: true, group: v[1], pair: v[2] };
    }

    const props = PropertiesService.getScriptProperties();
    const n = Number(props.getProperty("count") || 0);
    let group;
    if (n % 2 === 0) {
      // First person of a new pair: flip a coin.
      group = Math.random() < 0.5 ? "A" : "B";
      props.setProperty("pairFirst", group);
    } else {
      // Second person of the pair: gets whatever the first person didn't.
      group = props.getProperty("pairFirst") === "A" ? "B" : "A";
    }
    props.setProperty("count", String(n + 1));
    const pair = Math.floor(n / 2) + 1;

    const h = headers_();
    const row = h.map(function () { return ""; });
    const now = new Date();
    row[h.indexOf("id")] = id;
    row[h.indexOf("group")] = group;
    row[h.indexOf("pair")] = pair;
    row[h.indexOf("status")] = "started";
    row[h.indexOf("started_at")] = now;
    row[h.indexOf("last_update")] = now;
    row[h.indexOf("seq")] = 0;
    sh.appendRow(row);

    return { ok: true, group: group, pair: pair };
  } finally {
    lock.releaseLock();
  }
}

/**
 * POST: two jobs.
 *   - The survey sends {id, seq, fields} to save progress. In v2 it does this when
 *     someone starts, at most about once a minute while they move around, when
 *     they leave the tab (marked leaving: true), and once more on Submit.
 *   - The dashboard sends {action: "data", key: "..."} to read every row.
 */
function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: "bad data" });
  }
  if (data && data.action === "data") return json_(readAll_(data.key));

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_();
    const h = headers_();
    const r = findRow_(sh, data.id);
    if (!r) return json_({ ok: false, error: "unknown id" });

    const range = sh.getRange(r, 1, 1, h.length);
    const cur = range.getValues()[0];

    // Saves can arrive out of order. Only keep a save that's newer than what's here.
    const seqIdx = h.indexOf("seq");
    if (Number(data.seq) <= Number(cur[seqIdx] || 0)) return json_({ ok: true, skipped: true });

    const f = data.fields || {};
    const wasFinished = cur[h.indexOf("status")] === "finished";
    const next = h.map(function (key, i) {
      if (key === "last_update") return new Date();
      if (key === "seq") return Number(data.seq);
      if (key === "finished_at") return (f.status === "finished" && !cur[i]) ? new Date() : cur[i];
      if (key === "status" && wasFinished) return "finished";
      if (SERVER_ONLY.indexOf(key) !== -1) return cur[i];
      return Object.prototype.hasOwnProperty.call(f, key) ? clean_(f[key]) : cur[i];
    });
    range.setValues([next]);
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

// Makes a value from the page safe to put in the Sheet: short, and never a formula.
function clean_(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number" || typeof v === "boolean") return v;
  let s = String(v).slice(0, 500);
  if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s; // a leading ' tells Sheets "this is text"
  return s;
}

/* ===================== Dashboard ===================== */

// Checks the password without stopping early, so timing can't give away letters.
function sameText_(a, b) {
  a = String(a || "");
  b = String(b || "");
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Sends every row to the dashboard, but only with the right password. */
function readAll_(key) {
  const real = PropertiesService.getScriptProperties().getProperty("DASHBOARD_KEY");
  if (!real) return { ok: false, error: "no password yet: run setup() in Apps Script" };
  if (!sameText_(key, real)) return { ok: false, error: "wrong password" };
  const sh = sheet_();
  const h = headers_();
  const last = sh.getLastRow();
  const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, h.length).getValues();
  return { ok: true, headers: h, rows: rows, server_time: new Date() };
}

function makeKey_() {
  // 16 letters and digits, skipping ones that look alike (0/O, 1/l/I).
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 16; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
    if (i === 3 || i === 7 || i === 11) out += "-";
  }
  return out;
}

/**
 * Run this ONCE, right after you paste the code in. It:
 *   - makes the Responses tab with all the column names, and
 *   - makes your dashboard password and shows it in the Execution log below.
 * Running it again is safe. It keeps the same password.
 */
function setup() {
  sheet_();
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("DASHBOARD_KEY")) props.setProperty("DASHBOARD_KEY", makeKey_());
  showDashboardPassword();
}

/** Shows your dashboard password in the Execution log. */
function showDashboardPassword() {
  const key = PropertiesService.getScriptProperties().getProperty("DASHBOARD_KEY");
  Logger.log(key ? "Your dashboard password is:  " + key : "No password yet. Run setup() first.");
  return key;
}

/** Makes a brand-new dashboard password. The old one stops working right away. */
function newDashboardPassword() {
  PropertiesService.getScriptProperties().setProperty("DASHBOARD_KEY", makeKey_());
  return showDashboardPassword();
}

/**
 * Run this ONCE after your test runs, right after you delete the test rows,
 * so the real survey starts at pair 1. Don't run it once real people are taking it.
 */
function resetCounter() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty("count");
  props.deleteProperty("pairFirst");
}
