// Headless-browser click-through of the real index.html, talking to the real Code.gs
// (running on fake Google services). A fake clock makes every timing number exact.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas, seeded } = require("./gas-mock");
const { launch, wire, SITE } = require("./browser");

const T0 = Date.UTC(2026, 11, 15, 15, 0, 0);
const ITEM_KEYS = ["joke_brother", "story_lighthouse", "poem_rain", "review_umbrella", "joke_plant", "story_oak", "poem_dog", "review_alarm"];
const LABEL_A = { joke_brother: "AI", story_lighthouse: "Person", poem_rain: "AI", review_umbrella: "Person", joke_plant: "Person", story_oak: "AI", poem_dog: "Person", review_alarm: "AI" };
const labelFor = (key, g) => (g === "A" ? LABEL_A[key] : LABEL_A[key] === "AI" ? "Person" : "AI");

let browser;
test.before(async () => { browser = await launch(); });
test.after(async () => { await browser.close(); });

// One person's browser tab, with a fake clock we move forward by hand.
async function person(gas, sharedContext) {
  const context = sharedContext || await browser.newContext();
  const sim = { t: 0 }; // seconds since the clock started
  const log = sharedContext && sharedContext.__log ? sharedContext.__log : await wire(context, gas, { clock: () => sim.t });
  context.__log = log;
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.clock.install({ time: T0 });
  let paused = false;
  const P = {
    page, context, log, errors, sim,
    async wait(secs) { sim.t += secs; await page.clock.runFor(secs * 1000); },
    async open(q) {
      await page.goto(SITE + (q || ""));
      // From here on, time only moves when the test says so.
      if (!paused) { await page.clock.pauseAt(T0 + 60000); paused = true; }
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
    async submit() { await page.click("#submit"); await page.waitForSelector("text=Thanks, you're done!"); },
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
  const gas = createGas({ random: seeded(11) });
  const p = await person(gas);
  await p.open();
  assert.equal(await p.page.textContent("h1"), "Quick Rating Survey");
  await p.start();
  const st = await p.state();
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
  await flush(p);

  const row = gas.rowOf(st.id);
  const expected = {
    status: "finished", furthest_reached: "submitted", last_screen: "submitted",
    total_secs: 55, back_count: 3, back_secs: 7, review_secs: 9, review_edits: 2,
    ai_use: "A few times a week", age_range: "18 to 24",
    item_order: st.order.map((i) => ITEM_KEYS[i]).join(" > "), group: st.group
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
  assert.ok(row.finished_at, "finished_at is set");

  // Saves: one at Start, one beacon when the tab was hidden, one held-back save
  // a minute after the beacon, and the final one. v1 would have sent 17.
  const posts = p.log.posts.filter((x) => x.id === st.id);
  // Each save carries the active seconds so far, which pins down when it was sent:
  // 0 = Start, 18 = tab hidden, 48 = one minute after that (78s on the clock minus
  // the 30 hidden seconds), 55 = Submit.
  assert.deepEqual(posts.map((x) => x.fields.total_secs), [0, 18, 48, 55], "when each save was sent");
  assert.equal(posts[1].leaving, true, "the hidden-tab save is marked leaving");
  assert.equal(posts[1].fields.last_screen, `piece 4 of 8 (${key(3)})`);
  assert.equal(posts[1].type, "ping", "hidden-tab save uses sendBeacon (Chromium calls it a ping)");
  assert.ok(!posts[0].leaving && !posts[2].leaving && !posts[3].leaving);
  assert.equal(posts[3].fields.status, "finished");
  assert.deepEqual(posts.map((x) => x.seq), [1, 2, 3, 4]);
  assert.deepEqual(p.errors, []);

  // Already-taken screen, then ?reset lets the same device take it again.
  await p.open();
  assert.equal(await p.page.textContent("h2"), "You've already taken this survey");
  await p.open("?reset");
  assert.equal(new URL(p.page.url()).search, "", "?reset is removed from the address bar");
  assert.equal(await p.page.textContent("h1"), "Quick Rating Survey");
  await p.start();
  const st2 = await p.state();
  assert.notEqual(st2.id, st.id);
  assert.equal(st2.pair, 1, "second person to start is in pair 1");
  assert.notEqual(st2.group, st.group, "and gets the other group");
  await p.context.close();
});

test("reload in the middle resumes with the same group; quitting leaves the right row", async () => {
  const gas = createGas({ random: seeded(5) });
  const p = await person(gas);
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
  assert.equal(gas.rowOf(st.id).group, st.group);
  // Asking for a group again with the same id (like a double tap) gives the same group.
  assert.equal(gas.assign(st.id).group, st.group);

  await p.wait(4); await p.rate(5); await p.next();                    // first save after the reload goes out now
  await p.wait(4); await p.hide();                                     // they leave on piece 4 and never come back
  await flush(p);
  const row = gas.rowOf(st.id);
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
  assert.deepEqual(p.errors, []);
  await p.context.close();
});

test("someone who sits on one piece still gets saved within a minute", async () => {
  const gas = createGas({ random: seeded(8) });
  const p = await person(gas);
  await p.open();
  await p.start();
  const st = await p.state();
  await p.wait(10); await p.rate(5); await p.next();   // t=10: too soon, waits until t=60
  await p.wait(20); await p.rate(5); await p.next();   // t=30: still waiting (only one save waits at a time)
  assert.equal(p.log.posts.length, 1);
  await p.wait(30);                                    // t=60: the waiting save goes out
  await flush(p);
  assert.deepEqual(p.log.posts.map((x) => x.at), [0, 60]);
  assert.equal(gas.rowOf(st.id).furthest_reached, "piece 3 of 8");
  await p.context.close();
});

test("no internet on Start shows a message and lets them try again", async () => {
  const gas = createGas();
  const context = await browser.newContext();
  await wire(context, gas, { failScript: true });
  const page = await context.newPage();
  await page.goto(SITE);
  await page.click("#startBtn");
  await page.waitForSelector("text=Couldn't connect");
  assert.equal(await page.isEnabled("#startBtn"), true);
  await context.close();
});
