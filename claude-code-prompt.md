# Build spec: Stats Capstone Project v2 (answers stored in GitHub + dashboard)

## How to use this (for Zane)

1. Upload `index.html`, `Code.gs`, `README.md` and this file to your **Stats-Capstone-Project** repo (public).
2. Create a second repo named **Stats-Capstone-Data**. Make it **Private** and tick **Add a README file** so it has a main branch. Leave it otherwise empty.
3. Open Claude Code, pick the **Stats-Capstone-Project** repo, and send:
   > Read claude-code-prompt.md and follow it. Show me your plan before you write any code.
4. Read its plan, then say OK (or change things). When it's done, follow the setup steps in the new README.

---

## Instructions for Claude Code

### Ground rules
- **Plan first.** Read every file in this repo, then show me a short plan in plain words (what files you'll add or change and why). Wait for my OK before writing code.
- **Keep the previous version.** Before changing anything, copy the current `index.html`, `Code.gs` and `README.md` into `versions/v1/`. Add a `CHANGELOG.md` that says what changed in v2.
- **Never put a GitHub token or any secret in any file in any repo.** Not in code, comments, tests or docs.
- I'm on a **Chromebook** and set things up in the browser only. The setup steps you write for me can't need anything installed on my computer.
- Explain things simply. I'm learning to code.

### What exists now (v1)
- `index.html`: the survey. Single file, hosted on GitHub Pages. A start page, 8 pieces in random order rated 1 to 10, Back button, an "about you" page (AI use + age range), a review page with Edit buttons, and a debrief. It tracks a lot (time per piece, revisits, back count, rating changes, where people quit) and POSTs a full snapshot `{id, seq, fields}` to a Google Apps Script URL.
- `Code.gs`: Apps Script that (1) hands out groups in random pairs (every 2 people who start get one A and one B, and which of the two gets A is random) and (2) saves one row per person to a Google Sheet. It ignores out-of-order saves using `seq`, never lets a finished status go back to in progress, and never lets the page overwrite `id, group, pair, started_at, last_update, finished_at`.
- `README.md`: setup guide plus a table of what every data field means.

**Do not change:** the 8 pieces' text, which label each group sees, the start page wording, the debrief wording, the screens and how they work, or the list of tracked fields and their names. Those are part of my experiment design.

### What v2 needs to do

#### 1. Store answers in GitHub instead of a Google Sheet
- Answers live in my **private** repo `Stats-Capstone-Data` as **one JSON file per person**: `responses/<id>.json`, containing the same fields the Sheet had.
- The Apps Script is the only thing allowed to write there. It becomes a **standalone** Apps Script project (not attached to a Sheet) and **stores no survey data long term**. It only holds:
  - a fine-grained GitHub token in Script Properties (`GITHUB_TOKEN`), plus `GITHUB_OWNER` and `DATA_REPO`
  - the pair counter (same logic as v1)
  - a short-term cache of the newest snapshot per person, used for throttling (below)
- Keep the v1 rules: random pairs, `seq` ordering, finished never goes back to in progress, server-only fields are protected, and the same person asking for a group twice gets the same group.

#### 2. Stay well under GitHub's limits
GitHub allows about **80 content-creating requests per minute and 500 per hour**, and every file save is a commit. v1 saves on every screen change (about 15 per person), which is too many.
- **On the survey page:** send a progress save when they start, at most about once every 60 seconds while they move around, when the tab is hidden (use `sendBeacon` and mark it `leaving: true`), and on Submit. Keep everything else about `index.html` the same.
- **In the Apps Script:** keep the newest snapshot per person in `CacheService`. Write to GitHub right away only for: the first save (file created at Start), any `leaving` save, and the final `finished` save. Otherwise write at most once per person per 60 seconds.
- **Add a time-based trigger every 10 minutes** that writes any cached snapshot that's newer than what's in GitHub. This catches people who quit while their last save was being held back. Include a `setup()` function I can run once to create the trigger.
- Handle GitHub errors: on a 409/422 (file changed), re-fetch the file's `sha` and retry once. On 403/429 (rate limit), keep the snapshot cached and let the trigger retry later. Never lose a finished submission.
- Target: about 5 or fewer GitHub writes per person. Prove it in a test (see Testing).

#### 3. Dashboard at its own link
New file `dashboard/index.html` in this repo, so it's at `https://<me>.github.io/Stats-Capstone-Project/dashboard/`.
- **Key screen:** the first time it opens, it asks for a fine-grained GitHub token that is **read-only** (Contents: Read) and only for `Stats-Capstone-Data`. Save it in `localStorage` on that device only, with a **Forget key** button. Only ever send it to `api.github.com`. Without a key, show nothing but the key screen.
- **Demo data button** on the key screen that loads realistic fake responses, so I can preview everything without a key.
- Loads every `responses/*.json` from the private repo through the GitHub API. A **Refresh** button, and a "last loaded" time.
- A toggle for **Finished only** (default) vs. **Everyone** (includes in-progress and quit).

Sections:
1. **Live counts:** started, finished, still in progress or quit, completion rate, finished in Group A vs. Group B, number of pairs.
2. **Quit tracking:** a funnel chart of how many people reached each step (piece 1 through 8, about you, review, submitted), plus a list of where each quitter stopped.
3. **Graphs:**
   - Mean rating by label (AI vs. Person) with spread shown (error bars or dots)
   - Mean rating by label within each type (joke, story, poem, review), grouped bars
   - Dot plot or histogram of each finished person's **difference** = (average of their Person-labeled ratings) minus (average of their AI-labeled ratings). Positive means they rated "Person" higher.
   - Average seconds per piece, AI-labeled vs. Person-labeled
   - Average difference by AI-use level
   - Back count distribution
4. **Table:** one row per person with every field, sortable. Two CSV downloads:
   - **Wide:** one row per person, same column names as the v1 Sheet (documented in the README)
   - **Long:** one row per person per piece: `id, group, piece, type, label, rating, first_rating, changes, secs, visits, position`
5. **Paired t-test, collapsed by default** under a heading like "Check your work," so I can do the test myself first. Show: n, mean difference, SD of the differences, standard error, t, df, two-sided p-value, and a 95% confidence interval. Also list the conditions in plain words (random assignment, n of 30 or more or a dot plot with no strong skew or outliers, independence). Compute the p-value with a real t-distribution (for example, the regularized incomplete beta function). Don't use a normal approximation.

Style: clean and readable on a Chromebook screen and a phone. Charts can use Chart.js from `cdn.jsdelivr.net`, or hand-made SVG. Use colors that are easy to tell apart.

#### 4. Update the README
Rewrite the setup guide for v2, written for someone doing everything in a browser on a Chromebook:
1. Create the private `Stats-Capstone-Data` repo (with a README).
2. Create **token 1** for the Apps Script: fine-grained, only `Stats-Capstone-Data`, **Contents: Read and write**, expiring after the project ends.
3. Create **token 2** for the dashboard: fine-grained, only `Stats-Capstone-Data`, **Contents: Read-only**.
4. Apps Script: new standalone project at script.google.com, paste `Code.gs`, set the Script Properties, run `setup()` once, deploy as a web app (Execute as: Me, Who has access: Anyone), then paste the URL into `index.html`.
5. Turn on GitHub Pages for this repo (main branch, root).
6. Test: take the survey 4 times (use `?reset` to retake), quit once halfway, check that the files show up in the data repo and the dashboard reads them. Then delete the test files and run `resetCounter()`.
7. Remind me: redeploy as a **New version** after any `Code.gs` change, never share the `?reset` link, and what to do when a token expires.

Keep the field-meanings table and the label table. Add the difference definition and the long CSV format. Keep the limitations section, and add one line: the data passes through Google Apps Script on its way to GitHub but isn't stored there.

### Testing (required before you tell me it's done)
- **Apps Script logic:** run `Code.gs` in Node against mocked `UrlFetchApp`, `CacheService`, `PropertiesService`, `LockService`, `ContentService` and `ScriptApp`. Cover: pair balancing, same-id re-ask, `seq` ordering, finished never going back to in progress, protected fields, throttling, the trigger flush, sha-conflict retry, and rate-limit retry without losing a finished submission.
- **Load test:** simulate 100 people (some quitting partway) against the mocks. Print GitHub writes per person and the busiest minute and hour. Confirm pairs stay balanced.
- **Survey:** headless browser click-through: Back, Edit from review, reload in the middle (resumes with the same group), quit partway, submit, the already-taken screen and `?reset`. Every tracked number has to come out right.
- **Dashboard:** load the demo data, check that every chart and table renders with no console errors, and check that both CSVs download with the right columns. Check the t-test against an example worked by hand in the test (known differences gives known mean, SD, t and p).
- Take screenshots of the dashboard on desktop and phone sizes and look at them yourself.

### When you're done, tell me
- What changed (point me to the CHANGELOG)
- Exactly what I need to do next, in order
- Anything you couldn't test for real (like the live GitHub and Google connection), so I know to check it during my 4 test runs
