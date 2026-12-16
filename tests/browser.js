// Shared helpers for the headless-browser tests.
// Serves the repo's pages at https://survey.test/ and catches every submission to
// your Google Form, storing it in a fake Form (which works like the linked Sheet).
// Nothing ever reaches the real Google Form.
"use strict";
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const FormsData = require("../dashboard/forms-data.js");

const ROOT = path.join(__dirname, "..");
const SITE = "https://survey.test/";
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const FORM_ID = /const FORM_ID = "([^"]*)"/.exec(html)[1];
const FORM_FIELD = /const FORM_FIELD = "([^"]*)"/.exec(html)[1];
const FORM_URL = "https://docs.google.com/forms/d/e/" + FORM_ID + "/formResponse";

// Lets a test hide and show the tab (to act like switching apps or closing it).
const HIDDEN_SHIM = `
  window.__hidden = false;
  Object.defineProperty(Document.prototype, "hidden", { configurable: true, get() { return window.__hidden; } });
  Object.defineProperty(Document.prototype, "visibilityState", { configurable: true, get() { return window.__hidden ? "hidden" : "visible"; } });
  window.__setHidden = (h) => { window.__hidden = h; document.dispatchEvent(new Event("visibilitychange")); };
`;

/** A pretend Google Form + Sheet: one row per submission, with a Timestamp and the "data" answer. */
function createForm() {
  const form = {
    rows: [],
    submit(data, extra) { form.rows.push(Object.assign({ Timestamp: new Date().toLocaleString("en-US"), data }, extra || {})); },
    saves() { return form.rows.map((r) => FormsData.parseSubmission(r.data)).filter(Boolean); },
    // The CSV you get from the Sheet with File > Download > Comma-separated values.
    csv() {
      const q = (v) => (/[",\n\r]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
      return ["Timestamp,data"].concat(form.rows.map((r) => q(r.Timestamp) + "," + q(r.data))).join("\r\n") + "\r\n";
    },
    people() { return FormsData.merge(form.saves()); },
    person(id) { return form.people().find((r) => r.id === id) || null; }
  };
  return form;
}

/**
 * Wires a browser context: serves the site and catches form submissions.
 * opts.failForm: how many form submissions to fail (like no internet) before working again.
 *   The test can change it at any time.
 * Returns a log of requests and hosts.
 */
async function wire(context, form, opts) {
  opts = opts || {};
  const log = { requests: [], hosts: new Set(), posts: [] };
  await context.addInitScript(HIDDEN_SHIM);
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    log.hosts.add(url.host);
    log.requests.push({ url: req.url(), method: req.method(), type: req.resourceType(), body: req.postData() });
    if (req.url().startsWith(SITE)) {
      let p = url.pathname.replace(/^\//, "");
      if (p === "" || p.endsWith("/")) p += "index.html";
      const file = path.join(ROOT, p);
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: "not found" });
      const type = p.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8";
      return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(file) });
    }
    if (req.url() === FORM_URL && req.method() === "POST") {
      if (opts.failForm > 0) { opts.failForm--; return route.abort("internetdisconnected"); }
      const params = new URLSearchParams(req.postData() || "");
      const data = params.get(FORM_FIELD);
      form.submit(data, { type: req.resourceType() });
      log.posts.push(Object.assign({ type: req.resourceType() }, FormsData.parseSubmission(data) || {}, { raw: JSON.parse(data) }));
      return route.fulfill({ status: 200, contentType: "text/html", body: "<html>Your response has been recorded.</html>" });
    }
    return route.abort(); // nothing else is allowed out
  });
  return log;
}

async function launch() { return chromium.launch(); }

module.exports = { launch, wire, createForm, SITE, FORM_URL, FORM_FIELD, ROOT };
