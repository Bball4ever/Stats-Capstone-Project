// Headless-browser tests for dashboard/index.html: the t-test math, demo data,
// every chart and table, both CSV downloads, and the password flow against the
// real Code.gs (on fake Google services). Also saves screenshots to look at.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { devices } = require("playwright");
const { createGas, seeded } = require("./gas-mock");
const { launch, wire, SITE, SCRIPT_URL } = require("./browser");

const DASH = SITE + "dashboard/";
const SHOTS = process.env.SCREENSHOT_DIR || path.join(__dirname, "screenshots");
let browser;
test.before(async () => { browser = await launch(); });
test.after(async () => { await browser.close(); });

async function openDash(gas, contextOpts) {
  const context = await browser.newContext(Object.assign({ acceptDownloads: true }, contextOpts || {}));
  const log = await wire(context, gas);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.text()); });
  await page.goto(DASH);
  return { context, page, errors, log };
}

function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  return rows;
}
async function download(page, button) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click(button)]);
  return { name: dl.suggestedFilename(), text: fs.readFileSync(await dl.path(), "utf8") };
}

test("t-test math matches examples worked by hand", async () => {
  const { page, context } = await openDash(createGas());
  const r = await page.evaluate(() => {
    const S = window.Stats;
    return {
      ex: S.pairedT([1, 2, 3]),
      cauchy: S.tTwoSided(1, 1),
      df2: S.tTwoSided(2.5, 2),
      t30: S.tinv(0.975, 30), t10: S.tinv(0.975, 10), t2: S.tinv(0.975, 2),
      p10: S.tTwoSided(2.228138852, 10),
      ex2: S.pairedT([0.5, -0.25, 1, 0.75, 0, 1.5, 0.25, -0.5])
    };
  });
  // Differences 1, 2, 3 (worked by hand):
  //   mean = 6/3 = 2; SD = sqrt(((1-2)^2 + 0 + (3-2)^2) / 2) = 1; SE = 1/sqrt(3) = 0.57735
  //   t = 2 / 0.57735 = 3.46410; df = 2
  //   With df = 2, P(|T| >= t) = 1 - t / sqrt(2 + t^2) = 1 - 3.46410/sqrt(14) = 0.074180
  //   t* (df 2, 95%) = 4.302653 (t-table); CI = 2 ± 4.302653 × 0.57735 = (-0.484138, 4.484138)
  const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) < tol, `${what}: ${a} vs ${b}`);
  assert.equal(r.ex.n, 3); assert.equal(r.ex.df, 2);
  near(r.ex.mean, 2, 1e-12, "mean"); near(r.ex.sd, 1, 1e-12, "sd");
  near(r.ex.se, 1 / Math.sqrt(3), 1e-12, "se"); near(r.ex.t, 2 * Math.sqrt(3), 1e-9, "t");
  near(r.ex.p, 1 - (2 * Math.sqrt(3)) / Math.sqrt(14), 1e-9, "p");
  near(r.ex.tstar, 4.302653, 1e-5, "t*");
  near(r.ex.lo, -0.484138, 1e-5, "CI low"); near(r.ex.hi, 4.484138, 1e-5, "CI high");
  // df = 1 is the Cauchy distribution: P(|T| >= 1) = 1 - (2/pi) atan(1) = 0.5 exactly
  near(r.cauchy, 0.5, 1e-10, "df 1");
  near(r.df2, 1 - 2.5 / Math.sqrt(2 + 6.25), 1e-10, "df 2, t 2.5");
  // t-table values
  near(r.t30, 2.042272, 1e-5, "t* df 30"); near(r.t10, 2.228139, 1e-5, "t* df 10"); near(r.t2, 4.302653, 1e-5, "t* df 2");
  near(r.p10, 0.05, 1e-7, "p at t* df 10");
  // A second hand example: 0.5, -0.25, 1, 0.75, 0, 1.5, 0.25, -0.5
  //   sum = 3.25, mean = 0.40625; sum of squared deviations = 3.1171875; SD = sqrt(3.1171875/7) = 0.667317
  //   SE = 0.667317/sqrt(8) = 0.235931; t = 0.40625/0.235931 = 1.721892; df = 7; p = 0.12885 (t-table: between 0.10 and 0.20)
  near(r.ex2.mean, 0.40625, 1e-12, "ex2 mean"); near(r.ex2.sd, 0.667317, 1e-6, "ex2 sd");
  near(r.ex2.t, 1.721892, 1e-6, "ex2 t"); assert.ok(r.ex2.p > 0.10 && r.ex2.p < 0.20, "ex2 p " + r.ex2.p);
  near(r.ex2.p, 0.12885, 1e-4, "ex2 p");
  await context.close();
});

test("demo data: every section, chart and table renders with no console errors", async () => {
  const gas = createGas();
  const { page, errors, context } = await openDash(gas);
  // Key screen first, nothing else.
  assert.equal(await page.isVisible("#key"), true);
  assert.equal(await page.$("#counts"), null);
  await page.click("#demo");
  await page.waitForSelector("#counts");
  assert.match(await page.textContent(".banner"), /Demo data/);
  assert.equal(await page.locator(".tile").count(), 6);
  assert.equal(await page.locator(".funnel .track").count(), 11);
  assert.ok(await page.locator("#quitters tbody tr").count() > 0, "quitter list");
  for (const id of ["c-label", "c-type", "c-diff", "c-secs", "c-aiuse", "c-back"]) {
    const marks = await page.locator(`#${id} svg path, #${id} svg circle, #${id} svg rect`).count();
    assert.ok(marks > 1, id + " has marks");
    assert.equal(await page.locator(`#${id} .empty`).count(), 0, id + " is not empty");
  }
  const started = Number(await page.textContent(".tile:nth-child(1) .n"));
  const finished = Number(await page.textContent(".tile:nth-child(2) .n"));
  assert.equal(started, 64);
  assert.ok(finished > 30 && finished < 64);
  assert.equal(await page.locator("#people tbody tr").count(), finished, "Finished only is the default");
  await page.click("#fAll");
  assert.equal(await page.locator("#people tbody tr").count(), started);
  await page.click("#fFin");

  // Sorting by a column, both ways.
  await page.click('#people th[data-col="total_secs"]');
  let col = await page.$$eval("#people tbody tr", (trs, i) => trs.map((tr) => Number(tr.children[i].textContent)),
    await page.$$eval("#people th", (ths) => ths.findIndex((th) => th.dataset.col === "total_secs")));
  assert.deepEqual(col, col.slice().sort((a, b) => a - b));
  await page.click('#people th[data-col="total_secs"]');
  col = await page.$$eval("#people tbody tr", (trs, i) => trs.map((tr) => Number(tr.children[i].textContent)),
    await page.$$eval("#people th", (ths) => ths.findIndex((th) => th.dataset.col === "total_secs")));
  assert.deepEqual(col, col.slice().sort((a, b) => b - a));

  // CSVs
  const wide = await download(page, "#csvWide");
  const w = parseCSV(wide.text);
  assert.equal(wide.name, "survey-wide.csv");
  assert.deepEqual(w[0], gas.headers(), "wide CSV has the same columns as the Sheet");
  assert.equal(w.length - 1, finished);
  const long = await download(page, "#csvLong");
  const l = parseCSV(long.text);
  assert.equal(long.name, "survey-long.csv");
  assert.deepEqual(l[0], ["id", "group", "piece", "type", "label", "rating", "first_rating", "changes", "secs", "visits", "position"]);
  assert.equal(l.length - 1, finished * 8);
  assert.ok(l.slice(1).every((r) => r.length === 11 && /^(AI|Person)$/.test(r[4]) && /^[1-8]$/.test(r[10])));

  // The t-test starts collapsed, and its numbers match the CSV worked out separately here.
  assert.equal(await page.$eval("#check", (d) => d.open), false);
  await page.click("#check summary");
  const shown = Object.fromEntries(await page.$$eval("#ttest dd", (dds) => dds.map((d) => [d.dataset.k, d.textContent])));
  const h = w[0], idx = (k) => h.indexOf(k);
  const items = ["joke_brother", "story_lighthouse", "poem_rain", "review_umbrella", "joke_plant", "story_oak", "poem_dog", "review_alarm"];
  const diffs = w.slice(1).map((r) => {
    const avg = (lab) => { const v = items.filter((k) => r[idx(k + "_label")] === lab).map((k) => Number(r[idx(k + "_rating")])); return v.reduce((a, b) => a + b, 0) / v.length; };
    return avg("Person") - avg("AI");
  });
  const n = diffs.length, mean = diffs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(diffs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  assert.equal(Number(shown.n), n);
  assert.equal(shown.mean, mean.toFixed(4));
  assert.equal(shown.sd, sd.toFixed(4));
  assert.equal(shown.t, (mean / (sd / Math.sqrt(n))).toFixed(4));
  assert.equal(Number(shown.df), n - 1);
  assert.match(await page.textContent("#check"), /Random:.*Normal \/ large sample:.*Independent:/s);

  // Tooltips work.
  await page.hover("#c-type svg path[data-tip]");
  assert.match(await page.textContent("#tip"), /mean/);

  await page.click("#forget");
  assert.equal(await page.isVisible("#key"), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("live data: password check, saved on this device only, and sent only to the script", async () => {
  const gas = createGas({ random: seeded(4) });
  for (let i = 0; i < 6; i++) gas.assign("live" + i);
  gas.post({ id: "live0", seq: 9, fields: { status: "finished", furthest_reached: "submitted", joke_brother_rating: 9, story_lighthouse_rating: 4, joke_brother_label: "AI", story_lighthouse_label: "Person" } });
  gas.call("setup");
  const key = gas.props.DASHBOARD_KEY;

  const { page, errors, log, context } = await openDash(gas);
  assert.equal(await page.isEnabled("#key"), true, "live mode is on once the script URL is set");
  await page.fill("#key", "wrong-password");
  await page.click("#open");
  await page.waitForSelector("text=wrong password");
  assert.equal(await page.evaluate(() => localStorage.getItem("qrs_dashboard_key")), null);

  await page.fill("#key", key);
  await page.click("#open");
  await page.waitForSelector("#counts");
  assert.equal(await page.textContent(".tile:nth-child(1) .n"), "6");
  assert.equal(await page.textContent(".tile:nth-child(2) .n"), "1");
  assert.match(await page.textContent(".top"), /Live data/);
  assert.equal(await page.evaluate(() => localStorage.getItem("qrs_dashboard_key")), key);

  // New data shows up on Refresh.
  gas.assign("live6");
  await page.click("#refresh");
  await page.waitForFunction(() => document.querySelector(".tile .n").textContent === "7");

  // Coming back later skips the password screen.
  await page.reload();
  await page.waitForSelector("#counts");

  // The password never went anywhere except the script.
  for (const r of log.requests) {
    if ((r.body || "").includes(key) || r.url.includes(key)) assert.equal(r.url, SCRIPT_URL, "password only sent to the script");
  }
  assert.deepEqual([...log.hosts].sort(), ["script.google.com", "survey.test"]);
  assert.ok(log.requests.every((r) => !r.url.includes(key)), "password is never put in a URL");

  // Forget password.
  await page.click("#forget");
  assert.equal(await page.isVisible("#key"), true);
  assert.equal(await page.evaluate(() => localStorage.getItem("qrs_dashboard_key")), null);
  assert.deepEqual(errors, []);
  await context.close();
});

test("screenshots on a Chromebook-size screen and a phone, with nothing sticking out sideways", async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [name, opts] of [["desktop", { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }], ["phone", devices["iPhone 13"]]]) {
    const { page, errors, context } = await openDash(createGas(), opts);
    await page.screenshot({ path: path.join(SHOTS, `${name}-key.png`) });
    await page.click("#demo");
    await page.waitForSelector("#counts");
    await page.click("#check summary");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `${name}: page is ${overflow}px too wide`);
    await page.screenshot({ path: path.join(SHOTS, `${name}-dashboard.png`), fullPage: true });
    assert.deepEqual(errors, []);
    await context.close();
  }
});
