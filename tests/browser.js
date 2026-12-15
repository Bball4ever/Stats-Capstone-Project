// Shared helpers for the headless-browser tests.
// Serves the repo's pages at https://survey.test/ and sends every request to the
// Apps Script URL into the fake Apps Script from gas-mock.js, so the real
// index.html, dashboard and Code.gs all run together without the internet.
"use strict";
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const SITE = "https://survey.test/";
const SCRIPT_URL = "https://script.google.com/macros/s/TEST_DEPLOYMENT/exec";

function page(file) {
  return fs.readFileSync(path.join(ROOT, file), "utf8")
    .replace('const SCRIPT_URL = "PASTE_YOUR_SCRIPT_URL_HERE";', `const SCRIPT_URL = "${SCRIPT_URL}";`);
}

// Lets a test hide and show the tab (to act like switching apps or closing it).
const HIDDEN_SHIM = `
  window.__hidden = false;
  Object.defineProperty(Document.prototype, "hidden", { configurable: true, get() { return window.__hidden; } });
  Object.defineProperty(Document.prototype, "visibilityState", { configurable: true, get() { return window.__hidden ? "hidden" : "visible"; } });
  window.__setHidden = (h) => { window.__hidden = h; document.dispatchEvent(new Event("visibilitychange")); };
`;

/**
 * Wires a browser context to the fake script.
 * Returns { posts, requests, hosts } which fill up as the page talks to the script.
 *   posts: every POST body the script got, with the fake-clock time it arrived (if given)
 */
async function wire(context, gas, opts) {
  opts = opts || {};
  const log = { posts: [], requests: [], hosts: new Set() };
  const cors = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" };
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
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: "not found" });
      return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: page(p) });
    }
    if (req.url().split("?")[0] === SCRIPT_URL) {
      if (opts.failScript) return route.abort();
      if (req.method() === "GET") {
        const params = Object.fromEntries(url.searchParams);
        return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(gas.get(params)) });
      }
      const body = req.postData();
      let parsed = null;
      try { parsed = JSON.parse(body); } catch (e) {}
      if (parsed && parsed.action !== "data") log.posts.push(Object.assign({ at: opts.clock ? opts.clock() : Date.now(), type: req.resourceType() }, parsed));
      return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(gas.post(body)) });
    }
    return route.abort(); // nothing else is allowed out
  });
  return log;
}

async function launch() { return chromium.launch(); }

module.exports = { launch, wire, SITE, SCRIPT_URL, ROOT };
