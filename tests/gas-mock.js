// Runs the real Code.gs in Node, with fake versions of the Google services it uses
// (SpreadsheetApp, PropertiesService, LockService, ContentService, Logger).
// The fake Sheet keeps rows in memory and counts every write, so tests can check
// both what was saved and how much work the script did.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const CODE = fs.readFileSync(path.join(__dirname, "..", "Code.gs"), "utf8");

function makeSheet(name, stats) {
  const rows = []; // rows[0] is Sheet row 1
  return {
    rows,
    getName: () => name,
    getLastRow: () => rows.length,
    appendRow(r) { rows.push(r.slice()); stats.writes++; },
    setFrozenRows() {},
    getRange(row, col, nr, nc) {
      nr = nr || 1; nc = nc || 1;
      return {
        getValues() {
          stats.reads++;
          const out = [];
          for (let i = 0; i < nr; i++) {
            const src = rows[row - 1 + i] || [];
            const line = [];
            for (let j = 0; j < nc; j++) {
              const v = src[col - 1 + j];
              line.push(v === undefined ? "" : v);
            }
            out.push(line);
          }
          return out;
        },
        setValues(vals) {
          stats.writes++;
          vals.forEach((line, i) => {
            const r = rows[row - 1 + i] || (rows[row - 1 + i] = []);
            line.forEach((v, j) => { r[col - 1 + j] = v; });
          });
        }
      };
    }
  };
}

/**
 * Makes a fresh fake Apps Script project with Code.gs loaded.
 * opts.random: a Math.random replacement (for repeatable coin flips)
 * opts.now: a function returning the current time in ms (for a fake clock)
 */
function createGas(opts) {
  opts = opts || {};
  const stats = { writes: 0, reads: 0, posts: 0, gets: 0, lockWaits: 0 };
  const sheets = {};
  const props = {};
  const logs = [];
  let locked = false;

  const nowFn = opts.now || (() => Date.now());
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(nowFn()); }
    static now() { return nowFn(); }
  }

  const ctx = {
    console,
    JSON,
    Date: FakeDate,
    Math: Object.create(Math, { random: { value: opts.random || Math.random } }),
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (n) => sheets[n] || null,
        insertSheet: (n) => (sheets[n] = makeSheet(n, stats))
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: (k) => { delete props[k]; }
      })
    },
    LockService: {
      getScriptLock: () => ({
        waitLock() { if (locked) throw new Error("lock already held: calls should never overlap here"); locked = true; stats.lockWaits++; },
        releaseLock() { locked = false; }
      })
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (text) => ({ text, setMimeType() { return this; }, getContent() { return text; } })
    },
    Logger: { log: (m) => logs.push(String(m)) }
  };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx, { filename: "Code.gs" });
  const call = (name, ...args) => vm.runInContext(name, ctx)(...args);

  const api = {
    ctx, stats, props, logs, sheets,
    call,
    get: (params) => { stats.gets++; return JSON.parse(call("doGet", { parameter: params || {} }).text); },
    post: (body) => {
      stats.posts++;
      const contents = typeof body === "string" ? body : JSON.stringify(body);
      return JSON.parse(call("doPost", { postData: { contents } }).text);
    },
    assign: (id) => api.get({ action: "assign", id }),
    headers: () => Array.from(call("headers_")),
    rowOf(id) {
      const sh = sheets.Responses;
      if (!sh) return null;
      const h = api.headers();
      const r = sh.rows.find((x, i) => i > 0 && x[0] === id);
      if (!r) return null;
      const o = {};
      h.forEach((k, i) => { o[k] = r[i] === undefined ? "" : r[i]; });
      return o;
    },
    allRows() {
      const sh = sheets.Responses;
      return sh ? sh.rows.slice(1).map((r) => api.rowOf(r[0])) : [];
    }
  };
  return api;
}

// A small repeatable random number generator (so failures can be re-run exactly).
function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

module.exports = { createGas, seeded };
