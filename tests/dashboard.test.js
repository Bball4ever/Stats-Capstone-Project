// Headless-browser tests for dashboard/index.html: the t-test math, demo data,
// every chart and table, both CSV downloads, and opening the CSV from your Google
// Sheet (including junk and booby-trapped rows). Also saves screenshots to look at.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { devices } = require("playwright");
const os = require("os");
const FD = require("../dashboard/forms-data.js");
const { launch, wire, createForm, SITE } = require("./browser");

const DASH = SITE + "dashboard/";
const SHOTS = process.env.SCREENSHOT_DIR || path.join(__dirname, "screenshots");
let browser;
test.before(async () => { browser = await launch(); });
test.after(async () => { await browser.close(); });

async function openDash(form, contextOpts) {
  const context = await browser.newContext(Object.assign({ acceptDownloads: true }, contextOpts || {}));
  const log = await wire(context, form);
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
  const { page, context } = await openDash(createForm());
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
  const { page, errors, context } = await openDash(createForm());
  // Start screen first, nothing else.
  assert.equal(await page.isVisible('label[for="file"]'), true);
  assert.equal(await page.$("#counts"), null);
  await page.click("#demo");
  await page.waitForSelector("#counts");
  assert.match(await page.textContent(".banner"), /Demo data/);
  assert.equal(await page.locator(".tile").count(), 6);
  assert.equal(await page.locator(".funnel .track").count(), 11);
  assert.ok(await page.locator("#quitters tbody tr").count() > 0, "quitter list");
  for (const id of ["c-label", "c-type", "c-diff", "c-secs", "c-aiuse", "c-back", "c-changes", "c-backdiff", "c-timerating", "c-group", "c-piece", "c-position", "c-age", "c-sim", "c-box", "c-dist", "c-ageai", "c-ageaidiff", "c-generous", "c-attrition", "c-sign", "c-steady", "c-quality", "c-first", "c-earlylate", "c-firstlabel", "c-switch", "c-timeall"]) {
    const marks = await page.locator(`#${id} svg path, #${id} svg circle, #${id} svg rect`).count();
    assert.ok(marks > 1, id + " has marks");
    assert.equal(await page.locator(`#${id} .empty`).count(), 0, id + " is not empty");
    assert.ok(await page.locator(`#${id} .verdict`).count() >= 1, id + " has a significance badge");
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
  assert.deepEqual(w[0], FD.HEADERS, "wide CSV has the same columns as the Sheet");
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

  await page.click("#close");
  assert.equal(await page.isVisible('label[for="file"]'), true);
  assert.deepEqual(errors, []);
  await context.close();
});

// Writes a CSV like the one you download from the Google Sheet, to a temp file.
function sheetCSV(name, saves, extraRows) {
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const text = ["Timestamp,data"].concat(saves.map((sv, i) => q("12/16/2026 10:0" + (i % 10) + ":00") + "," + q(JSON.stringify(sv))), extraRows || []).join("\r\n") + "\r\n";
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "csv-")), name);
  fs.writeFileSync(file, text);
  return file;
}
const T = Date.UTC(2026, 11, 16, 15, 0, 0);
const LABEL_A = { joke_brother: "AI", story_lighthouse: "Person", poem_rain: "AI", review_umbrella: "Person", joke_plant: "Person", story_oak: "AI", poem_dog: "Person", review_alarm: "AI" };
// A save like the survey sends. ratings are in the order of FD.ITEMS; missing = not rated yet.
function fullSave(id, group, seq, status, ratings, extra) {
  const f = { status, total_secs: 80, furthest_reached: status === "finished" ? "submitted" : "piece 3 of 8", last_screen: status === "finished" ? "submitted" : "piece 3 of 8 (poem_rain)",
    item_order: FD.ITEMS.join(" > "), back_count: 1, back_secs: 2, review_secs: 9, review_edits: 0, ai_use: "Every day", age_range: "18 to 24" };
  FD.ITEMS.forEach((k, i) => {
    const lab = group === "A" ? LABEL_A[k] : LABEL_A[k] === "AI" ? "Person" : "AI";
    const r = ratings[i] === undefined ? "" : ratings[i];
    Object.assign(f, { [k + "_label"]: lab, [k + "_rating"]: r, [k + "_first_rating"]: r, [k + "_changes"]: 0, [k + "_secs"]: 10, [k + "_visits"]: r === "" ? 0 : 1, [k + "_position"]: i + 1 });
  });
  return { v: 2, id, seq, group, started: T, t: T + seq * 1000, fields: Object.assign(f, extra || {}) };
}

test("opening the Sheet's CSV: one row per person, junk skipped, nothing runs, nothing is sent", async () => {
  const { page, errors, log, context } = await openDash(createForm());
  // Not a survey file: a clear message, and we stay on the start screen.
  await page.setInputFiles("#file", sheetCSV("wrong.csv", []));
  await page.waitForSelector("text=doesn't have any survey answers");

  const all8 = [6, 7, 5, 8, 4, 9, 6, 7];
  const evil = '<img src=x onerror="window.__pwned=1">';
  const file = sheetCSV("Stats Capstone Responses - Form Responses 1.csv", [
    fullSave("p_aaaa1111", "A", 1, "in progress", [6]),
    fullSave("p_aaaa1111", "A", 3, "finished", all8),
    fullSave("p_aaaa1111", "A", 2, "in progress", [6, 7]),
    fullSave("p_aaaa1111", "A", 3, "finished", all8), // the retry of the final save
    fullSave("p_bbbb2222", "B", 1, "in progress", [8, 8], { last_screen: evil, ai_use: '=HYPERLINK("http://x","click")' }),
    fullSave("p_cccc3333", "B", 2, "finished", [9, 3, 9, 3, 9, 3, 9, 3])
  ], ['"12/16/2026 9:59:00",test', '"12/16/2026 10:30:00","not a save"']);
  await page.setInputFiles("#file", file);
  await page.waitForSelector("#counts");
  assert.match(await page.textContent(".top"), /Stats Capstone Responses - Form Responses 1\.csv/);
  assert.match(await page.textContent(".top"), /6 saves, 2 other rows skipped/);
  assert.equal(await page.textContent(".tile:nth-child(1) .n"), "3", "3 people started");
  assert.equal(await page.textContent(".tile:nth-child(2) .n"), "2", "2 finished");
  assert.equal(await page.textContent(".tile:nth-child(6) .n"), "1 / 2", "started in A / B");
  assert.equal(await page.locator("#people tbody tr").count(), 2);
  await page.click("#fAll");
  assert.equal(await page.locator("#people tbody tr").count(), 3);

  // The booby-trapped answer shows up as plain text, and nothing runs.
  assert.equal(await page.evaluate(() => window.__pwned), undefined);
  assert.equal(await page.locator("img").count(), 0);
  assert.ok((await page.textContent("#quitters")).includes(evil));
  // In the downloaded CSV, the formula is turned into plain text so spreadsheet apps won't run it.
  const wide = parseCSV((await download(page, "#csvWide")).text);
  assert.deepEqual(wide[0], FD.HEADERS);
  const col = (k) => FD.HEADERS.indexOf(k);
  const b = wide.find((r) => r[0] === "p_bbbb2222");
  assert.equal(b[col("ai_use")], `'=HYPERLINK("http://x","click")`);
  const a = wide.find((r) => r[0] === "p_aaaa1111");
  assert.equal(a[col("status")], "finished");
  assert.equal(a[col("seq")], "3");
  assert.equal(a[col("finished_at")], new Date(T + 3000).toISOString());
  assert.equal(a[col("pair")], "");

  // The t-test, worked by hand for the 2 finished people:
  //   Person A (group A) rated 6,7,5,8,4,9,6,7. AI-labeled pieces (joke_brother, poem_rain,
  //   story_oak, review_alarm) got 6,5,9,7 = 6.75 average; Person-labeled got 7,8,4,6 = 6.25.
  //   Difference = 6.25 - 6.75 = -0.5.
  //   Person C (group B, labels flipped) rated 9,3,9,3,9,3,9,3. Person-labeled (joke_brother,
  //   poem_rain, story_oak, review_alarm) got 9,9,3,3 = 6; AI-labeled got 3,3,9,9 = 6. Difference = 0.
  //   n = 2, mean = -0.25, SD = sqrt((0.25² + 0.25²)/1) = 0.3536, SE = 0.3536/sqrt(2) = 0.25,
  //   t = -0.25/0.25 = -1, df = 1, and with df = 1 the two-sided p = 1 - (2/π)·atan(1) = 0.5.
  await page.click("#check summary");
  const shown = Object.fromEntries(await page.$$eval("#ttest dd", (dds) => dds.map((d) => [d.dataset.k, d.textContent])));
  assert.deepEqual([shown.n, shown.mean, shown.sd, shown.se, shown.t, shown.df, shown.p],
    ["2", "-0.2500", "0.3536", "0.2500", "-1.0000", "1", "0.5000"]);

  // Quitting check, which always counts everyone: Group A 1 of 1 finished, Group B 1 of 2 (p_bbbb2222 quit).
  //   pooled p = 2/3, SE = sqrt(2/9 x (1 + 1/2)) = 0.577, z = 0.5 / 0.577 = 0.87, p = 2 x (1 - 0.8068) = 0.386
  assert.deepEqual(await page.$$eval("#c-attrition details.nums", (ds) => [...ds[1].querySelectorAll("tbody td")].map((td) => td.textContent)),
    ["Finished %, Group A − Group B", "+50 points", "-19 to 100 points", "0.87", "0.386"]);
  assert.match(await page.textContent("#c-attrition .verdict"), /✓ No significant difference in who finished \(p = 0\.386\)/);
  // Loading newer answers replaces the data.
  await page.click("#more");
  await page.setInputFiles("#file", sheetCSV("newer.csv", [fullSave("p_dddd4444", "A", 1, "finished", all8)]));
  await page.waitForFunction(() => (document.querySelector(".tile .n") || {}).textContent === "1");
  assert.match(await page.textContent(".top"), /newer\.csv/);

  // Nothing ever left the browser: the only requests were for the page itself.
  assert.deepEqual([...log.hosts], ["survey.test"]);
  assert.ok(log.requests.every((r) => r.method === "GET"));
  assert.deepEqual(errors, []);
  await context.close();
});

test("the newer graphs and their stats tables (numbers worked by hand)", async () => {
  const { page, errors, context } = await openDash(createForm());
  // secs = 2 x rating on every piece, so the time trend is exactly +5 points per 10 seconds.
  const secs = (rs) => Object.fromEntries(FD.ITEMS.map((k, i) => [k + "_secs", rs[i] * 2]));
  const r1 = [6, 7, 5, 8, 4, 9, 6, 7], r2 = [5, 5, 5, 5, 5, 5, 5, 5], r3 = [9, 3, 9, 3, 3, 9, 3, 9];
  const file = sheetCSV("extras.csv", [
    // Group A. AI pieces: joke_brother, poem_rain, story_oak, review_alarm. Difference = 6.25 - 6.75 = -0.5
    // joke_brother (AI) went 4 -> 6: up 2.
    fullSave("p_one11111", "A", 1, "finished", r1, Object.assign(secs(r1), { back_count: 0, joke_brother_first_rating: 4, joke_brother_changes: 1 })),
    // Difference 0. story_lighthouse (Person) went 7 -> 5: down 2. poem_rain (AI) changed twice, ended where it started.
    fullSave("p_two22222", "A", 1, "finished", r2, Object.assign(secs(r2), { back_count: 2, story_lighthouse_first_rating: 7, story_lighthouse_changes: 1, poem_rain_changes: 2 })),
    // Group B (labels flipped). AI pieces all rated 3, Person pieces all rated 9: difference +6.
    fullSave("p_three333", "B", 1, "finished", r3, Object.assign(secs(r3), { back_count: 4 }))
  ]);
  await page.setInputFiles("#file", file);
  await page.waitForSelector("#c-changes");

  const nums = (id, n) => page.$$eval(`#${id} details.nums`, (ds, n) => [...ds[n].querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((td) => td.textContent)), n || 0);
  // 1. What changed: AI up 1 / down 0 / same 1, Person up 0 / down 1 / same 0.
  assert.deepEqual(await nums("c-changes"), [
    ["AI label", "12", "2", "1", "0", "1", "+1.00"],
    ["Person label", "12", "1", "0", "1", "0", "-2.00"]
  ]);
  assert.match(await page.textContent("#c-changes"), /AI label: 2 of 12 ratings changed \(17%\), average change \+1\.00\. Person label: 1 of 12 ratings changed \(8%\), average change -2\.00\./);
  // Size of each change. AI: +2 and 0 -> mean 1, SD sqrt(2) = 1.41, SE 1, CI 1 ± 12.706 x 1.
  assert.deepEqual(await nums("c-changes", 1), [
    ["AI label", "2", "1.00", "1.41", "1.00", "-11.71 to 13.71", "1.00", "0.00", "2.00"],
    ["Person label", "1", "-2.00", "–", "–", "–", "-2.00", "-2.00", "-2.00"]
  ]);
  assert.deepEqual(await nums("c-changes", 2), [
    ["p_one11111", "Joke", "AI label", "4", "6", "+2", "1"],
    ["p_two22222", "Poem", "AI label", "5", "5", "0", "2"],
    ["p_two22222", "Short story", "Person label", "7", "5", "-2", "1"]
  ]);
  // 2. Going back vs difference: points (0, -0.5), (2, 0), (4, 6).
  //   slope = Sxy/Sxx = 13/8 = 1.625, intercept = 1.8333 - 1.625 x 2 = -1.42, r = 13/sqrt(8 x 26.1667) = 0.8985, r² = 0.81
  //   residuals 0.9167, -1.8333, 0.9167 -> SSE 5.0417, SE of slope = sqrt(5.0417/1/8) = 0.794, t = 2.05, df = 1,
  //   p = 1 - (2/pi)·atan(2.047) = 0.289, CI = 1.625 ± 12.706 x 0.794 = -8.462 to 11.712
  assert.deepEqual(await nums("c-backdiff"), [["All", "3", "1.625", "0.794", "-8.462 to 11.712", "2.05", "1", "0.289", "-1.42", "0.90", "0.81"]]);
  //   times back 0, 2, 4: mean 2, SD 2, SE 1.15, CI 2 ± 4.303 x 1.155 (df = 2). Differences -0.5, 0, 6: mean 1.83, SD 3.62, SE 2.09, CI 1.83 ± 4.303 x 2.088
  assert.deepEqual(await nums("c-backdiff", 1), [
    ["Times back", "3", "2.0", "2.0", "1.2", "-3.0 to 7.0", "2.0", "0.0", "4.0"],
    ["Difference", "3", "1.83", "3.62", "2.09", "-7.15 to 10.82", "0.00", "-0.50", "6.00"]
  ]);
  assert.equal(await page.locator("#c-backdiff svg circle[data-tip]").count(), 3);
  // 3. Time vs rating: 12 AI and 12 Person dots, each line exactly 0.5 points per second, r = 1.
  const fit = await nums("c-timerating");
  assert.deepEqual(fit.map((r) => [r[0], r[1], r[2], r[9], r[10]]), [["AI label", "12", "0.500", "1.00", "1.00"], ["Person label", "12", "0.500", "1.00", "1.00"]]);
  assert.match(await page.textContent("#c-timerating"), /AI label trend: \+5\.00 points per 10 extra seconds \(r = 1\.00, p < 0\.001, n = 12\)/);
  assert.equal(await page.locator("#c-timerating svg circle[data-tip]").count(), 24);
  // Both labels together: still secs = 2 x rating for all 24 ratings, so one line with exactly +5 points per 10 seconds and r = 1.
  assert.match(await page.textContent("#c-timeall"), /Trend: \+5\.00 points per 10 extra seconds \(r = 1\.00, p < 0\.001, n = 24\)/);
  assert.equal(await page.locator("#c-timeall svg circle[data-tip]").count(), 24);
  assert.equal(await page.locator("#c-timeall svg line[data-tip]").count(), 1, "one combined trend line");
  assert.match(await page.textContent("#c-timeall .verdict"), /^Trend: ✓ Statistically significant \(p < 0\.001\)/);
  // Mean rating by label shows the difference. AI means 6.75, 5, 3 -> 4.92; Person means 6.25, 5, 9 -> 6.75; difference +1.83
  // (the same as the paired differences -0.5, 0, 6 from above, with t = 0.88, df = 2, p = 0.473).
  assert.equal(await page.textContent("#c-label p.small"),
    "Difference (Person − AI): +1.83 points. 95% CI -7.15 to 10.82, paired t-test p = 0.473, n = 3 people. People rated the “Person” pieces higher.");
  assert.match(await page.textContent("#c-label svg"), /difference \+1\.83/);
  assert.deepEqual((await nums("c-label"))[2], ["Difference (Person − AI)", "3", "1.83", "3.62", "2.09", "-7.15 to 10.82", "0.00", "-0.50", "6.00"]);
  // "What does this mean?" is under every graph, and reads the numbers correctly.
  const explain = (id) => page.$eval(`#${id} details.explain`, (d) => d.textContent);
  for (const id of ["c-label", "c-diff", "c-group", "c-type", "c-piece", "c-position", "c-aiuse", "c-age", "c-secs", "c-back", "c-changes", "c-backdiff", "c-timerating"]) {
    assert.match(await explain(id), /^What does this mean\?/, id + " has an explanation");
  }
  const lab = await explain("c-label");
  assert.match(lab, /averaged 6\.75 and pieces labeled “Written by AI” averaged 4\.92, a difference of \+1\.83 points, in favor of the “Person” label/);
  assert.match(lab, /Not statistically significant \(p = 0\.473, which is 0\.05 or more\)/);
  assert.match(lab, /between -7\.15 and 10\.82 points\. That range includes 0/);
  assert.match(lab, /only 3 people, which is very small/);
  // A perfect straight line is significant, but only association.
  const tr = await explain("c-timerating");
  assert.match(tr, /AI label: every 10 extra seconds goes with a change of \+5\.00 points in the rating: a strong relationship \(r = 1\.00; the line explains 100%/);
  assert.match(tr, /Statistically significant \(p < 0\.001\): the rating really did tend to rise as time spent went up/);
  assert.match(tr, /association, not causation/);
  assert.match(await explain("c-changes"), /only 3 ratings changed in total/);
  assert.match(await explain("c-group"), /Only one group|They point different ways|They agree/);
  // The bold badges and the main result box.
  const badges = (id) => page.$$eval(`#${id} .verdict`, (vs) => vs.map((v) => v.className.replace("verdict ", "") + ": " + v.textContent));
  assert.match(await page.textContent("#mainResult"), /people rated pieces labeled “Written by a person” 1\.83 points higher than pieces labeled “Written by AI” \(n = 3 people\)/);
  assert.match(await page.textContent("#mainResult"), /✗ Not statistically significant \(p = 0\.473\): this difference could be just luck/);
  assert.equal(await page.getAttribute("#mainResult", "class"), "main-result luck");
  assert.deepEqual(await badges("c-label"), ["luck: ✗ Not statistically significant (p = 0.473): could be just luck"]);
  assert.deepEqual(await badges("c-timerating"), [
    "sig: AI label trend: ✓ Statistically significant (p < 0.001): unlikely to be just luck. But it's association, not cause and effect",
    "sig: Person label trend: ✓ Statistically significant (p < 0.001): unlikely to be just luck. But it's association, not cause and effect"
  ]);
  assert.deepEqual(await badges("c-group"), ["luck: Group A: ✗ Not statistically significant (p = 0.500): could be just luck"]);
  // ...and each group, type and piece is marked right on the graph.
  const marks = (id) => page.$$eval(`#${id} svg text.mark`, (ts) => ts.map((x) => x.textContent));
  assert.deepEqual(await marks("c-group"), ["✗ p = 0.500", "–"]);
  assert.equal((await marks("c-piece")).length, 8);
  assert.ok((await marks("c-piece")).every((m) => m === "–"), "no piece has 2+ ratings with each label here");
  assert.equal((await marks("c-type")).length, 4);
  assert.deepEqual(await marks("c-age"), ["–", "✗", "–", "–", "–", "–", "–"]);
  assert.deepEqual(await badges("c-back"), ["none: No test here: this graph just describes what people did"]);
  // Generous vs harsh: (average rating, difference) = (6.5, -0.5), (5, 0), (6, 6).
  //   Sxy = 0.6667, Sxx = 1.1667 -> slope 0.571; r = 0.6667 / sqrt(1.1667 x 26.1667) = 0.12
  const gen = (await nums("c-generous"))[0];
  assert.deepEqual([gen[0], gen[1], gen[2], gen[9]], ["All", "3", "0.571", "0.12"]);
  // Everyone here finished, so there's nothing to compare in the quitting check.
  assert.deepEqual(await badges("c-attrition"), ["none: Not enough variety to test yet"]);
  // 4. Groups. A: -0.5 and 0 -> mean -0.25, SD 0.35, SE 0.25, CI -0.25 ± 12.706 x 0.25, t = -1, p = 0.5, d = -0.25/0.354 = -0.71. B: only 6.
  assert.deepEqual(await nums("c-group"), [
    ["Group A", "2", "-0.25", "0.35", "0.25", "-3.43 to 2.93", "-0.25", "-0.50", "0.00", "-1.00", "1", "0.500", "-0.71"],
    ["Group B", "1", "6.00", "–", "–", "–", "6.00", "6.00", "6.00", "–", "–", "–", "–"]
  ]);
  assert.deepEqual(await nums("c-group", 1), [["Group A − Group B", "–", "–", "–", "–", "–"]], "Group B has 1 person: too few for a t-test");
  // 5. Age: all 3 said 18 to 24. t = 1.833/2.088 = 0.88, df 2, p = 1 - t/sqrt(t² + 2) = 0.473.
  assert.deepEqual((await nums("c-age"))[1], ["18 to 24", "3", "1.83", "3.62", "2.09", "-7.15 to 10.82", "0.00", "-0.50", "6.00", "0.88", "2", "0.473"]);
  assert.equal((await nums("c-age"))[0][1], "0", "no one under 18");
  // 6. Position 1 was joke_brother for everyone here: 6, 5, 9 -> mean 6.67, SD 2.08, SE 1.20, CI 6.67 ± 4.303 x 1.202.
  assert.deepEqual((await nums("c-position"))[0], ["1", "3", "6.67", "2.08", "1.20", "1.50 to 11.84", "6.00", "5.00", "9.00"]);
  // 7. Each piece: joke_brother was rated 6 and 5 with the AI label (group A) and 9 with the Person label (group B).
  const pieces = await nums("c-piece");
  assert.deepEqual(pieces[0].slice(0, 5), ["Little brother", "Joke", "AI label", "2", "5.50"]);
  assert.deepEqual(pieces[1].slice(0, 5), ["Little brother", "Joke", "Person label", "1", "9.00"]);
  assert.equal(pieces.length, 16);
  assert.deepEqual(errors, []);
  await context.close();
});

test("simulation, boxplot, rating spread, and age vs. AI use (numbers worked by hand)", async () => {
  const { page, errors, context } = await openDash(createForm());
  // Group A: AI pieces are #0, 2, 5, 7. Rating AI pieces 5 and Person pieces 5 + k gives a difference of exactly k.
  const r = (k) => [5, 5 + k, 5, 5 + k, 5 + k, 5, 5 + k, 5];
  const who = [ // age, AI use, difference
    ["Under 18", "Never", 2], ["18 to 24", "A few times a month or less", 1], ["25 to 34", "About once a week", 1],
    ["35 to 49", "Every day", 0], ["50 to 64", "A few times a week", -1]];
  await page.setInputFiles("#file", sheetCSV("ageai.csv", who.map(([age, ai, k], i) => fullSave("p_age0000" + i, "A", 1, "finished", r(k), { age_range: age, ai_use: ai }))));
  await page.waitForSelector("#c-sim");
  const nums = (id, n) => page.$$eval(`#${id} details.nums`, (ds, n) => [...ds[n].querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((td) => td.textContent)), n || 0);
  const badges = (id) => page.$$eval(`#${id} .verdict`, (vs) => vs.map((v) => v.textContent));

  // Simulation: differences 2, 1, 1, 0, -1 (mean 0.6, sum 3). With 5 people there are 2^5 = 32 possible coin flips.
  // Sums ±2 ±1 ±1 ±1 (the 0 doubles each): |sum| >= 3 for 5, 3, -3, -5 = 1 + 3 + 3 + 1 = 8 of 16, so 16 of 32, p = 0.5.
  assert.deepEqual((await nums("c-sim"))[0], ["Every possible coin flip (exact)", "32", "16", "0.500"]);
  assert.match(await page.textContent("#c-sim"), /16 of 32 \(50%\)/);
  assert.deepEqual(await badges("c-sim"), ["Simulation: ✗ Not statistically significant (p = 0.500): could be just luck"]);
  // "Run a new simulation" switches to 10,000 random coin flips; the answer should land near the exact 0.5.
  await page.click("#simAgain");
  assert.match(await page.textContent("#c-sim"), /10,000 pretend surveys \(new run #1\)/);
  const simP = Number((await nums("c-sim"))[0][3]);
  assert.equal((await nums("c-sim"))[0][0], "Random coin flips (simulation)");
  assert.ok(Math.abs(simP - 0.5) < 0.03, "a random run is close to the exact answer: " + simP);
  await page.click("#simAgain");
  assert.match(await page.textContent("#simHistory"), /^Your runs so far: 0\.\d{3}, 0\.\d{3}\./);
  assert.equal(await page.locator("#c-sim .hide-btn").count(), 1, "still has its Hide button");
  await page.click("#simReset");
  assert.deepEqual((await nums("c-sim"))[0], ["Every possible coin flip (exact)", "32", "16", "0.500"]);
  assert.equal(await page.locator("#simHistory").count(), 0);
  // Boxplot: sorted -1, 0, 1, 1, 2 -> Q1 0, median 1, Q3 1, IQR 1, fences -1.5 to 2.5, no outliers; skewness -0.40.
  assert.deepEqual((await nums("c-box"))[0], ["-1.00", "0.00", "1.00", "1.00", "2.00", "1.00", "0.60", "1.14", "-0.40", "-1.50 to 2.50", "none"]);
  assert.deepEqual(await badges("c-box"), ["✓ n = 5 is under 30, but no outliers and roughly symmetric, so the Normal condition looks OK"]);
  // Rating spread: every AI-labeled rating is 5 (20 of them); Person-labeled: 7, 6, 6, 5, 4 four times each.
  const dist = await nums("c-dist");
  assert.deepEqual(dist[4], ["5", "20", "100%", "4", "20%"]);
  assert.deepEqual(dist[5], ["6", "0", "0%", "8", "40%"]);
  assert.deepEqual([dist[3][3], dist[6][3]], ["4", "4"]);
  // Age vs AI use: ages ranked 1-5, AI use codes 0, 1, 2, 4, 3 -> ranks 1, 2, 3, 5, 4.
  // Spearman r = 1 - 6 x (0 + 0 + 0 + 1 + 1) / (5 x 24) = 0.90, t = 0.9 x sqrt(3 / 0.19) = 3.58, df 3.
  const corr = (await nums("c-ageai", 1))[0];
  assert.deepEqual(corr.slice(0, 5), ["Age vs. AI use", "5", "0.90", "3.58", "3"]);
  assert.ok(Math.abs(Number(corr[5]) - 0.037) < 0.002, "p for t = 3.58 with df 3 is about 0.037: " + corr[5]);
  assert.equal((await nums("c-ageai"))[7][6], "5", "total");
  // Multiple regression: difference ~ age + AI use (checked separately with numpy):
  // intercept 1.97, age -0.84 (SE 0.26, t -3.27), AI use +0.16 (SE 0.26, t 0.61), df 2, R² 0.95.
  // With df = 2, p = 1 - |t| / sqrt(t² + 2): age 0.082, AI use 0.603.
  assert.deepEqual(await nums("c-ageaidiff"), [
    ["Intercept", "+1.97", "0.28", "7.03", "2", "0.020"],
    ["Age (per step up, with AI use held the same)", "-0.84", "0.26", "-3.27", "2", "0.082"],
    ["AI use (per step up, with age held the same)", "+0.16", "0.26", "0.61", "2", "0.603"],
    ["R² (share of the spread explained)", "0.95", "", "", "", ""]
  ]);
  assert.deepEqual(await badges("c-ageaidiff"), [
    "Age, with AI use held the same: ✗ Not statistically significant (p = 0.082): could be just luck",
    "AI use, with age held the same: ✗ Not statistically significant (p = 0.603): could be just luck"
  ]);
  assert.match(await page.textContent("#c-ageaidiff"), /\+2\.0 \(1\)/, "Under 18 / Never square shows +2.0 with 1 person");
  assert.deepEqual(errors, []);
  await context.close();
});

test("steadiness, sign test, piece quality, and the order people saw things in (numbers worked by hand)", async () => {
  const { page, errors, context } = await openDash(createForm());
  // Every piece's position = its place in FD.ITEMS (1 to 8). By position, Group A sees AI, P, AI, P, P, AI, P, AI; Group B the opposite.
  const r1 = [5, 7, 5, 7, 9, 5, 9, 5]; // A: AI 5s, Person 7, 7, 9, 9 -> difference +3 (first 4 pieces +2, last 4 +4)
  const r2 = [6, 6, 6, 6, 6, 6, 6, 6]; // A: difference 0
  const r3 = [8, 4, 8, 4, 4, 8, 4, 8]; // B: Person 8s, AI 4s -> +4
  const r4 = [5, 6, 5, 6, 6, 5, 6, 5]; // B: Person 5s, AI 6s -> -1
  await page.setInputFiles("#file", sheetCSV("order.csv", [
    fullSave("p_ord00001", "A", 1, "finished", r1), fullSave("p_ord00002", "A", 2, "finished", r2),
    fullSave("p_ord00003", "B", 3, "finished", r3), fullSave("p_ord00004", "B", 4, "finished", r4)]));
  await page.waitForSelector("#c-switch");
  const nums = (id, n) => page.$$eval(`#${id} details.nums`, (ds, n) => [...ds[n].querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((td) => td.textContent)), n || 0);
  const badges = (id) => page.$$eval(`#${id} .verdict`, (vs) => vs.map((v) => v.textContent));
  const explain = (id) => page.$eval(`#${id} .explain-body`, (e) => e.textContent);

  // Sign test: differences 3, 0, 4, -1 -> 2 favor Person, 1 favors AI, 1 tie left out, n = 3.
  // Every outcome 0-3 is at least 0.5 from 1.5, so the exact p = 1. Share 2/3 = 67%, CI 0.667 ± 1.96 × 0.272 = 13% to 100% (capped).
  // z = (0.667 - 0.5) / sqrt(0.25/3) = 0.58, p = 0.564.
  assert.deepEqual(await nums("c-sign"), [["2", "1", "1", "3", "67%", "13% to 100%", "1.000", "0.58", "0.564"]]);
  assert.deepEqual(await badges("c-sign"), ["Sign test: ✗ Not statistically significant (p = 1.000): could be just luck"]);
  assert.match(await explain("c-sign"), /2 of 3 people \(67%\) rated the “Person” pieces higher and 1 \(33%\)/);
  assert.match(await explain("c-sign"), /you'd expect about 1\.5 each way/);

  // Steady: in finishing order, differences 3, 0, 4, -1. With all 4: mean 1.5, SD 2.380, SE 1.190, t 1.260, df 3,
  // p = 1 - (2/pi)(atan(t/√3) + (t/√3)/(1 + t²/3)) = 0.297; CI 1.5 ± 3.182 × 1.190 = -2.29 to 5.29, width 7.58.
  assert.deepEqual(await nums("c-steady"), [["4", "+1.50", "-2.29 to 5.29", "7.58", "0.297"]]);
  assert.deepEqual(await badges("c-steady"), ["✗ Not statistically significant yet with 4 people (p = 0.297): could be just luck"]);
  assert.equal(await page.locator("#c-steady svg circle[data-tip]").count(), 3, "one point each after 2, 3 and 4 people");
  assert.match(await page.getAttribute("#c-steady svg circle[data-tip]", "data-tip"), /After 2 people: average difference \+1\.50 \(95% CI -17\.56 to 20\.56, p = 0\.500\)/);

  // Piece quality: Houseplant and Dog 6.25 (9, 6, 4, 6), four pieces 6.00, Lighthouse and Umbrella 5.75.
  const q = await nums("c-quality");
  assert.deepEqual(q.map((r) => [r[0], r[2], r[4]]), [
    ["Houseplant", "1", "6.25"], ["Dog", "1", "6.25"], ["Little brother", "2", "6.00"], ["Rain", "2", "6.00"],
    ["Oak tree", "2", "6.00"], ["Alarm clock", "2", "6.00"], ["Lighthouse", "1", "5.75"], ["Umbrella", "1", "5.75"]]);
  // Group A's differences 3, 0 (mean 1.5); Group B's 4, -1 (mean 1.5). Quality gap = (1.5 - 1.5)/2 = 0 (both sets average 6.00).
  // Label with quality balanced out = (1.5 + 1.5)/2 = 1.5, SE = sqrt(4.5/2 + 12.5/2)/2 = 1.458, t 1.03, Welch df 8.5²/(2.25² + 6.25²) = 1.6.
  const qg = await nums("c-quality", 2);
  assert.deepEqual([qg[0][0], qg[0][1], qg[0][3], qg[0][4], qg[0][5]], ["Quality gap (Set 1 − Set 2)", "0.00", "0.00", "1.6", "1.000"]);
  assert.deepEqual([qg[1][1], qg[1][3], qg[1][4]], ["+1.50", "1.03", "1.6"]);
  assert.deepEqual((await nums("c-quality", 1)).map((r) => r[2]), ["6.00", "6.00"]);

  // First piece only (Little brother): AI for Group A (5, 6), Person for Group B (8, 5).
  // Welch: +1.00, SE sqrt(0.5/2 + 4.5/2) = 1.581, t 0.63, df 2.5²/(0.25² + 2.25²) = 1.2.
  assert.deepEqual((await nums("c-first")).map((r) => r.slice(0, 3)), [["AI label", "2", "5.50"], ["Person label", "2", "6.50"]]);
  const fw = (await nums("c-first", 1))[0];
  assert.deepEqual([fw[0], fw[1], fw[3], fw[4]], ["Person − AI (first piece only)", "+1.00", "0.63", "1.2"]);

  // Early vs late: early gaps 2, 0, 4, -1 and late gaps 4, 0, 4, -1. Late - early = 2, 0, 0, 0:
  // mean 0.5, SD 1, SE 0.5, t 1, df 3, p = 1 - (2/pi)(pi/6 + 0.433) = 0.391.
  assert.deepEqual((await nums("c-earlylate", 1))[0], ["Late − early", "4", "0.50", "1.00", "0.50", "-1.09 to 2.09", "0.00", "0.00", "2.00", "1.00", "3", "0.391"]);
  assert.deepEqual(await badges("c-earlylate"), ["Early vs. late: ✗ Not statistically significant (p = 0.391): could be just luck"]);

  // First label vs the rest. 1st AI (Group A): gaps on the other 7 = 3 and 0; averages 47/7 = 6.71 and 6.00.
  // 1st Person (Group B): gaps 4 and -1; averages 40/7 = 5.71 and 39/7 = 5.57. Gap difference 0; average difference -0.71.
  assert.deepEqual((await nums("c-firstlabel", 1)).map((r) => r.slice(0, 3)), [["AI label", "2", "6.36"], ["Person label", "2", "5.64"]]);
  const fl = await nums("c-firstlabel", 2);
  assert.deepEqual([fl[0][1], fl[1][1]], ["0.00", "-0.71"]);

  // Same label vs a switch (A by position: AI P AI P P AI P AI, so only position 5 follows the same label):
  //   AI after AI: 4 (p3), 6 (p4) -> 5.00.   AI after a switch: 5,5,5, 6,6,6, 4,4,4, 6,6,6 -> 63/12 = 5.25
  //   Person after Person: 9 (p1), 6 (p2) -> 7.50.   Person after a switch: 7,7,9, 6,6,6, 8,8,8, 5,5,5 -> 80/12 = 6.67
  assert.deepEqual((await nums("c-switch")).map((r) => r.slice(0, 4)), [
    ["AI label", "After the same label", "2", "5.00"], ["AI label", "After a switch", "12", "5.25"],
    ["Person label", "After the same label", "2", "7.50"], ["Person label", "After a switch", "12", "6.67"]]);
  assert.deepEqual((await nums("c-switch", 1)).map((r) => r.slice(0, 2)), [["AI label: switch − same", "+0.25"], ["Person label: switch − same", "-0.83"]]);
  assert.match(await explain("c-switch"), /a gap of \+1\.42\. Right after a piece with the same label, the gap was \+2\.50/);
  assert.match(await explain("c-switch"), /bigger after the same label/);

  // They sit in the new section, which the chooser lists.
  assert.deepEqual(await page.$$eval("#graphs > h3", (hs) => hs.map((h) => h.textContent)),
    ["The label effect", "The order people saw things in", "Who it affected most", "Checking the experiment", "Extra patterns"]);
  assert.deepEqual(errors, []);
  await context.close();
});

test("choosing which graphs to show, and downloading a report of just those", async () => {
  const { page, errors, context } = await openDash(createForm());
  await page.click("#demo");
  await page.waitForSelector("#chooser input");
  const total = await page.locator("#graphs .chart").count();
  assert.equal(await page.textContent("#shownCount"), `${total} of ${total} graphs shown`);
  const visible = () => page.$$eval("#graphs .chart", (cs) => cs.filter((c) => getComputedStyle(c).display !== "none").map((c) => c.id));

  // "Hide" on a graph hides it and unticks its box; ticking the box brings it back.
  await page.click("#c-type .hide-btn");
  assert.ok(!(await visible()).includes("c-type"));
  assert.equal(await page.isChecked('#chooser input[data-part="c-type"]'), false);
  await page.check('#chooser input[data-part="c-type"]');
  assert.ok((await visible()).includes("c-type"));

  // "Only statistically significant" keeps exactly the graphs with a green "statistically significant" badge.
  await page.click("#pickSig");
  const sig = await page.$$eval("#graphs .chart", (cs) => cs.filter((c) => [...c.querySelectorAll(".verdict.sig")].some((v) => /statistically significant/i.test(v.textContent))).map((c) => c.id));
  assert.ok(sig.length >= 1);
  assert.deepEqual(await visible(), sig);
  // ...then add one that isn't significant, to show it next to them.
  await page.check('#chooser input[data-part="c-label"]');
  const chosen = await visible();
  assert.ok(chosen.includes("c-label"));
  // A whole section with nothing shown hides its heading too.
  const headings = await page.$$eval("#graphs > h3", (hs) => hs.filter((h) => getComputedStyle(h).display !== "none").map((h) => h.textContent));
  assert.ok(headings.length < 4, "empty sections' headings are hidden: " + headings);
  // Other parts can be hidden too.
  await page.uncheck('#chooser input[data-part="quit"]');
  assert.equal(await page.isVisible("#quit"), false);
  // What's hidden survives switching to Everyone (which redraws the page).
  await page.click("#fAll");
  await page.waitForSelector("#chooser input");
  await page.click("#fFin");
  await page.waitForSelector("#chooser input");
  assert.deepEqual(await visible(), chosen);
  assert.equal(await page.isVisible("#quit"), false);

  // The report has the title, exactly the chosen graphs (with badges, explanations and numbers opened up), and nothing else.
  await page.fill("#repTitle", "My <stats> project");
  const rep = await download(page, "#dlReport");
  assert.match(rep.name, /^survey-report-\d{4}-\d{2}-\d{2}\.html$/);
  const html = rep.text;
  assert.match(html, /<title>My &lt;stats&gt; project<\/title>/);
  assert.equal((html.match(/<div class="chart"/g) || []).length, chosen.length, "one chart per chosen graph");
  assert.equal((html.match(/<svg /g) || []).length, chosen.length);
  assert.ok(html.includes("Mean rating by label"));
  assert.ok(!html.includes("Mean rating by label, for each type") || chosen.includes("c-type"));
  assert.ok(html.includes("Counts") && !html.includes("Where people quit"), "counts in, the hidden quit section out");
  assert.ok(html.includes("Check your work"));
  assert.ok(!html.includes("Everyone's data") && !/<table[^>]*id="people"/.test(html), "no one's individual answers");
  assert.ok(!/class="hide-btn"/.test(html) && !/<input/.test(html), "no buttons or boxes from the dashboard");
  assert.ok(!/<details(?![^>]*open)/.test(html), "everything is opened up");
  assert.ok(!/data-tip=/.test(html));
  assert.ok(/<script/.test(html) === false, "the report runs no scripts");
  // The report opens on its own, with no errors.
  const r = await context.newPage();
  const rErrors = [];
  r.on("pageerror", (e) => rErrors.push(String(e)));
  await r.setContent(html);
  assert.equal(await r.locator(".chart").count(), chosen.length);
  assert.equal(await r.textContent("h1"), "My <stats> project");
  assert.deepEqual(rErrors, []);
  await r.close();

  // "Show all" brings everything back.
  await page.click("#pickAll");
  assert.equal(await page.textContent("#shownCount"), `${total} of ${total} graphs shown`);
  assert.deepEqual(errors, []);
  await context.close();
});

test("pasting answers copied out of Google Sheets (Ctrl+A, Ctrl+C, Ctrl+V)", async () => {
  const { page, errors, log, context } = await openDash(createForm());
  // Nothing useful pasted: a clear message.
  await page.fill("#paste", "hello\tworld");
  await page.click("#loadPaste");
  await page.waitForSelector("text=Couldn't find any survey answers in what you pasted");
  // What Google Sheets puts on the clipboard: tabs between cells, one line per row,
  // and the header row too. Quoted cells (with doubled quote marks) work as well.
  const saves = [fullSave("p_aaaa1111", "A", 1, "in progress", [6]), fullSave("p_aaaa1111", "A", 2, "finished", [6, 7, 5, 8, 4, 9, 6, 7]),
    fullSave("p_bbbb2222", "B", 1, "in progress", [8, 8])];
  const lines = saves.map((sv, i) => "12/16/2026 10:0" + i + ":00\t" + (i === 2 ? '"' + JSON.stringify(sv).replace(/"/g, '""') + '"' : JSON.stringify(sv)));
  await page.fill("#paste", ["Timestamp\tdata"].concat(lines).join("\n"));
  await page.click("#loadPaste");
  await page.waitForSelector("#counts");
  assert.match(await page.textContent(".top"), /From pasted answers \(3 saves\)/);
  assert.equal(await page.textContent(".tile:nth-child(1) .n"), "2");
  assert.equal(await page.textContent(".tile:nth-child(2) .n"), "1");
  // "Load newer answers" goes back to the paste box, empty and ready.
  await page.click("#more");
  assert.equal(await page.inputValue("#paste"), "");
  assert.deepEqual([...log.hosts], ["survey.test"], "nothing pasted is sent anywhere");
  assert.deepEqual(errors, []);
  await context.close();
});

test("screenshots on a Chromebook-size screen and a phone, with nothing sticking out sideways", async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [name, opts] of [["desktop", { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }], ["phone", devices["iPhone 13"]]]) {
    const { page, errors, context } = await openDash(createForm(), opts);
    await page.screenshot({ path: path.join(SHOTS, `${name}-start.png`) });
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
