// Headless-browser click-through of the real index.html. Its saves go to a fake copy
// of your Google Form, and the rows are combined the same way the dashboard does it
// (dashboard/forms-data.js). A fake clock makes every timing number exact.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { launch, wire, createForm, SITE, FORM_URL } = require("./browser");

const T0 = Date.UTC(2026, 11, 15, 15, 0, 0);
const START = T0 + 60000; // the clock is paused here once the page opens; Start is tapped at this time
const ITEM_KEYS = ["joke_brother", "story_lighthouse", "poem_rain", "review_umbrella", "joke_plant", "story_oak", "poem_dog", "review_alarm"];
const LABEL_A = { joke_brother: "AI", story_lighthouse: "Person", poem_rain: "AI", review_umbrella: "Person", joke_plant: "Person", story_oak: "AI", poem_dog: "Person", review_alarm: "AI" };
const labelFor = (key, g) => (g === "A" ? LABEL_A[key] : LABEL_A[key] === "AI" ? "Person" : "AI");
const iso = (ms) => new Date(ms).toISOString();

let browser;
test.before(async () => { browser = await launch(); });
test.after(async () => { await browser.close(); });

// One person's browser tab, with a fake clock we move forward by hand.
async function person(form, opts) {
  const context = await browser.newContext();
  const wireOpts = Object.assign({}, opts || {});
  const log = await wire(context, form, wireOpts);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.clock.install({ time: T0 });
  let paused = false;
  const P = {
    page, context, log, errors, wireOpts,
    async wait(secs) { await page.clock.runFor(secs * 1000); },
    async open(q) {
      await page.goto(SITE + (q || ""));
      // From here on, time only moves when the test says so.
      if (!paused) { await page.clock.pauseAt(START); paused = true; }
    },
    state: () => page.evaluate(() => JSON.parse(localStorage.getItem("qrs_state_v1"))),
    async start() { await page.click("#startBtn"); await page.waitForSelector(".badge"); },
    async rate(n) { await page.click(`.scale button[data-r="${n}"]`); },
    next: () => page.click("#next"),
    back: () => page.click("#back"),
    toReview: () => page.click("#toReview"),
    async edit(pos) { await page.click(`[data-edit="${pos}"]`); },
    editAbout: () => page.click("#editAbout"),
    async about(ai, age) { await page.check(`input[name="ai_use"][value="${ai}"]`); await page.check(`input[name="age_range"][value="${age}"]`); },
    async submit() { await page.click("#submit"); await page.waitForSelector("text=Thanks, you're done!"); await page.waitForSelector("#shareText"); },
    hide: () => page.evaluate(() => window.__setHidden(true)),
    show: () => page.evaluate(() => window.__setHidden(false)),
    step: () => page.textContent(".meta span"),
    badge: () => page.textContent(".badge")
  };
  return P;
}
// Gives saves that are already on their way (fetch, sendBeacon) a moment to arrive.
// This waits in real time, not on the page's paused clock.
const flush = () => new Promise((r) => setTimeout(r, 300));

test("full run with Back, Edit, a hidden tab and Submit: every tracked number is right", async () => {
  const form = createForm();
  const p = await person(form);
  await p.open();
  assert.equal(await p.page.textContent("h1"), "Quick Rating Survey");
  assert.equal(await p.page.$(".banner"), null, "not in demo mode: the form is set up");
  await p.start();
  const st = await p.state();
  assert.match(st.group, /^[AB]$/);
  const key = (pos) => ITEM_KEYS[st.order[pos]];
  assert.equal(await p.badge(), labelFor(key(0), st.group) === "AI" ? "Written by AI" : "Written by a person");

  await p.wait(5); await p.rate(7); await p.wait(1); await p.next();          // piece 1: 6s           (t=6)
  await p.wait(3); await p.rate(4); await p.back();                           // piece 2: 3s, Back      (t=9)
  assert.equal(await p.step(), "1 of 8");
  await p.wait(2); await p.rate(8); await p.next();                           // piece 1 again: +2s     (t=11)
  await p.wait(1); await p.next();                                            // piece 2 again: +1s     (t=12)
  await p.wait(4); await p.rate(5); await p.next();                           // piece 3: 4s            (t=16)
  await p.wait(2); await p.hide(); await p.wait(30); await p.show();          // piece 4: tab hidden 30s (t=18..48)
  await p.wait(2); await p.rate(6); await p.next();                           // piece 4: 4s active     (t=50)
  for (const r of [7, 8, 9, 10]) { await p.wait(4); await p.rate(r); await p.next(); } // pieces 5-8 (t=66)
  assert.equal(await p.page.textContent("h2"), "Two quick questions");
  await p.wait(6); await p.about("A few times a week", "18 to 24"); await p.next(); // about: 6s (t=72)
  assert.equal(await p.page.textContent("h2"), "Check your answers");
  await p.wait(5); await p.edit(2);                                           // review 5s, Edit piece 3 (t=77)
  assert.equal(await p.step(), "3 of 8");
  await p.wait(2); await p.rate(9); await p.toReview();                       // piece 3 again: +2s     (t=79)
  await p.wait(3); await p.editAbout();                                       // review +3s             (t=82)
  await p.wait(2); await p.toReview();                                        // about again: 2s        (t=84)
  await p.wait(1); await p.submit();                                          // review +1s             (t=85)
  await flush();

  const row = form.person(st.id);
  const expected = {
    status: "finished", furthest_reached: "submitted", last_screen: "submitted",
    total_secs: 55, back_count: 3, back_secs: 7, review_secs: 9, review_edits: 2,
    ai_use: "A few times a week", age_range: "18 to 24",
    item_order: st.order.map((i) => ITEM_KEYS[i]).join(" > "), group: st.group, pair: "",
    started_at: iso(START), finished_at: iso(START + 85000), last_update: iso(START + 85000), seq: 4
  };
  for (const [k, v] of Object.entries(expected)) assert.equal(row[k], v, k);
  const perPiece = [
    { rating: 8, first_rating: 7, changes: 1, secs: 8, visits: 2 },
    { rating: 4, first_rating: 4, changes: 0, secs: 4, visits: 2 },
    { rating: 9, first_rating: 5, changes: 1, secs: 6, visits: 2 },
    { rating: 6, first_rating: 6, changes: 0, secs: 4, visits: 1 },
    { rating: 7, first_rating: 7, changes: 0, secs: 4, visits: 1 },
    { rating: 8, first_rating: 8, changes: 0, secs: 4, visits: 1 },
    { rating: 9, first_rating: 9, changes: 0, secs: 4, visits: 1 },
    { rating: 10, first_rating: 10, changes: 0, secs: 4, visits: 1 }
  ];
  perPiece.forEach((exp, pos) => {
    const k = key(pos);
    for (const [f, v] of Object.entries(exp)) assert.equal(row[k + "_" + f], v, k + "_" + f);
    assert.equal(row[k + "_position"], pos + 1, k + "_position");
    assert.equal(row[k + "_label"], labelFor(k, st.group), k + "_label");
  });

  // Saves (form submissions): one at Start, one beacon when the tab was hidden,
  // one held-back save a minute after the beacon, and the final one. v1 would have sent 17.
  // Each carries the active seconds so far, which pins down when it was sent:
  // 0 = Start, 18 = tab hidden, 48 = a minute after that (78s on the clock minus
  // the 30 hidden seconds), 55 = Submit.
  const posts = p.log.posts.filter((x) => x.id === st.id);
  assert.deepEqual(posts.map((x) => x.fields.total_secs), [0, 18, 48, 55], "when each save was sent");
  assert.deepEqual(posts.map((x) => x.t - START), [0, 18000, 78000, 85000], "save times on the clock");
  assert.equal(posts[1].leaving, true, "the hidden-tab save is marked leaving");
  assert.equal(posts[1].fields.last_screen, `piece 4 of 8 (${key(3)})`);
  assert.equal(posts[1].type, "ping", "hidden-tab save uses sendBeacon (Chromium calls it a ping)");
  assert.ok(!posts[0].leaving && !posts[2].leaving && !posts[3].leaving);
  assert.equal(posts[3].fields.status, "finished");
  assert.deepEqual(posts.map((x) => x.seq), [1, 2, 3, 4]);
  assert.ok(posts.every((x) => x.group === st.group && x.started === START));
  assert.equal(form.rows.length, 4, "4 rows in the Sheet for this person");
  // The page only ever talks to this site and your Google Form.
  assert.deepEqual([...p.log.hosts].sort(), ["docs.google.com", "survey.test"]);
  assert.ok(p.log.requests.filter((r) => r.url.includes("docs.google.com")).every((r) => r.url === FORM_URL && r.method === "POST"));
  assert.deepEqual(p.errors, []);

  // Already-taken screen, then ?reset lets the same device take it again.
  await p.open();
  assert.equal(await p.page.textContent("h2"), "You've already taken this survey");
  // The share box: the plain link (no ?reset), the "friend's stats project" wording,
  // nothing that gives the experiment away, and a working Copy button.
  const msg = await p.page.inputValue("#shareText");
  assert.ok(msg.includes(SITE + "\n"), "message has the plain survey link");
  assert.match(msg, /friend's stats project/);
  assert.match(msg, /2 friends who haven't taken it yet/);
  assert.doesNotMatch(msg, /\bAI\b|label|reset/i);
  await p.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: SITE });
  await p.page.click("#copyShare");
  await p.page.waitForSelector("text=Copied! Now paste it into a text.");
  assert.equal(await p.page.evaluate(() => navigator.clipboard.readText()), msg);
  await p.open("?reset");
  assert.equal(new URL(p.page.url()).search, "", "?reset is removed from the address bar");
  assert.equal(await p.page.textContent("h1"), "Quick Rating Survey");
  await p.start();
  const st2 = await p.state();
  assert.notEqual(st2.id, st.id);
  assert.match(st2.group, /^[AB]$/);
  await flush();
  assert.equal(form.person(st2.id).status, "in progress", "the new run is saved as a separate person");
  assert.equal(form.person(st.id).status, "finished", "and the first run stays finished");
  await p.context.close();
});

test("reload in the middle resumes with the same group; quitting leaves the right row", async () => {
  const form = createForm();
  const p = await person(form);
  await p.open();
  await p.start();
  const st = await p.state();
  const key = (pos) => ITEM_KEYS[st.order[pos]];
  await p.wait(3); await p.rate(6); await p.next();
  await p.wait(2); await p.rate(3); await p.next();
  await p.wait(1);
  await p.page.reload();
  await p.page.waitForSelector(".badge");
  const st2 = await p.state();
  assert.equal(st2.id, st.id);
  assert.equal(st2.group, st.group);
  assert.deepEqual(st2.order, st.order);
  assert.equal(await p.step(), "3 of 8", "comes back to the same piece");
  assert.equal(await p.badge(), labelFor(key(2), st.group) === "AI" ? "Written by AI" : "Written by a person");
  await flush();
  assert.equal(form.person(st.id).group, st.group);

  await p.wait(4); await p.rate(5); await p.next();                    // first save after the reload goes out now
  await p.wait(4); await p.hide();                                     // they leave on piece 4 and never come back
  await flush();
  const row = form.person(st.id);
  assert.equal(row.status, "in progress");
  assert.equal(row.furthest_reached, "piece 4 of 8");
  assert.equal(row.last_screen, `piece 4 of 8 (${key(3)})`);
  assert.equal(row[key(0) + "_rating"], 6);
  assert.equal(row[key(1) + "_rating"], 3);
  assert.equal(row[key(2) + "_rating"], 5);
  assert.equal(row[key(3) + "_rating"], "");
  assert.equal(row[key(3) + "_secs"], 4, "time on the piece they quit on still counts");
  assert.equal(row[key(3) + "_visits"], 1);
  assert.equal(row.finished_at, "");
  assert.equal(row.started_at, iso(START), "start time survives the reload");
  assert.deepEqual(p.errors, []);
  await p.context.close();
});

test("someone who sits on one piece still gets saved within a minute", async () => {
  const form = createForm();
  const p = await person(form);
  await p.open();
  await p.start();
  const st = await p.state();
  await p.wait(10); await p.rate(5); await p.next();   // t=10: too soon, waits until t=60
  await p.wait(20); await p.rate(5); await p.next();   // t=30: still waiting (only one save waits at a time)
  await flush();
  assert.equal(p.log.posts.length, 1);
  await p.wait(30);                                    // t=60: the waiting save goes out
  await flush();
  assert.deepEqual(p.log.posts.map((x) => x.t - START), [0, 60000]);
  assert.equal(form.person(st.id).furthest_reached, "piece 3 of 8");
  await p.context.close();
});

test("if Submit can't reach the form, they're told, and tapping Submit again works", async () => {
  const form = createForm();
  const p = await person(form);
  await p.open();
  await p.start();
  const st = await p.state();
  for (let i = 0; i < 8; i++) { await p.rate(5); await p.next(); }
  await p.about("Never", "Under 18"); await p.next();
  p.wireOpts.failForm = 2; // no internet for both tries
  await p.page.click("#submit");
  await p.page.waitForSelector("text=Your answers didn't send");
  assert.equal(await p.page.textContent("h2"), "Check your answers");
  await flush();
  assert.equal(form.person(st.id).status, "in progress");
  await p.submit(); // internet is back
  await flush();
  assert.equal(form.person(st.id).status, "finished");
  await p.context.close();
});

test("a single dropped connection on Submit is retried automatically", async () => {
  const form = createForm();
  const p = await person(form);
  await p.open();
  await p.start();
  const st = await p.state();
  for (let i = 0; i < 8; i++) { await p.rate(7); await p.next(); }
  await p.about("Every day", "25 to 34"); await p.next();
  p.wireOpts.failForm = 1;
  await p.submit();
  await flush();
  assert.equal(form.person(st.id).status, "finished");
  await p.context.close();
});
