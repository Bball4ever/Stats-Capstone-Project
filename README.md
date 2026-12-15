# Stats Capstone Project: Quick Rating Survey

A one-link survey that tests whether a "Written by AI" label changes how people rate short pieces of writing.

- People open one link, tap Start, and get put in Group A or Group B in random pairs (every 2 people get one A and one B).
- They rate 8 pieces (2 jokes, 2 short stories, 2 poems, 2 product reviews) in a random order, from 1 to 10.
- They can go back to earlier pieces at any time, and they can edit any answer from the review page before submitting.
- Everything gets saved to a Google Sheet in your Google Drive, including time on each piece, how often people go back, and where people quit.
- **New in v2:** a private dashboard with live counts, a quit funnel, graphs, CSV downloads, and a hidden "Check your work" paired t-test. See [CHANGELOG.md](CHANGELOG.md).

## What's in here

| File | What it is |
|---|---|
| `index.html` | The survey itself. GitHub Pages hosts this. |
| `dashboard/index.html` | The dashboard. It's at your survey link + `dashboard/`. |
| `Code.gs` | The Google Apps Script that hands out groups, saves answers, and feeds the dashboard. It goes in your Google Sheet. The copy here is just for safekeeping. |
| `README.md` | This guide. |
| `CHANGELOG.md` | What changed in each version. |
| `versions/v1/` | The original v1 files, untouched. |
| `tests/` | Automated tests. You don't need these to run the survey. |

---

## Setup (about 10 minutes, all in the browser on your Chromebook)

You only do two things: set up the Google Sheet script, and turn on GitHub Pages.

### Step 1: Set up the Google Sheet and script

1. Go to **sheets.new** while signed into your Gmail. Name the sheet something like `Stats Capstone Responses`.
2. Click **Extensions > Apps Script**.
3. Delete the starter code. Open `Code.gs` in this repo on GitHub, click the **Copy raw file** button (two overlapping squares, top right of the code), paste it into Apps Script, and click the **Save** icon.
4. **Make your dashboard password:** in the dropdown at the top (next to **Debug**), pick **setup**, then click **Run**.
   - Google will ask for permission: click **Review permissions** and pick your account.
   - If you see "Google hasn't verified this app," click **Advanced**, then **Go to (your project name)**, then **Allow**. This is normal for a script you made yourself.
   - The **Execution log** opens at the bottom and says `Your dashboard password is: xxxx-xxxx-xxxx-xxxx`. Write it down somewhere safe. (Lost it? Run **showDashboardPassword** the same way.)
5. Click **Deploy > New deployment**.
6. Click the gear icon next to "Select type" and choose **Web app**.
7. Set:
   - **Execute as:** Me
   - **Who has access:** Anyone
8. Click **Deploy**, then copy the **Web app URL**. It starts with `https://script.google.com/macros/s/` and ends with `/exec`.

### Step 2: Put the script URL into the survey and dashboard

The easiest way: **send the Web app URL to Claude** and it'll put it in both files for you.

To do it yourself instead: open `index.html` on GitHub, click the pencil icon, and find this line near the top of the `<script>` section:
```js
const SCRIPT_URL = "PASTE_YOUR_SCRIPT_URL_HERE";
```
Replace `PASTE_YOUR_SCRIPT_URL_HERE` with your Web app URL (keep the quotes) and commit. Then do the exact same thing in `dashboard/index.html`.

### Step 3: Turn on GitHub Pages

1. In this repo, go to **Settings > Pages**.
2. Under "Build and deployment," set Source to **Deploy from a branch**, branch **main**, folder **/ (root)**, and click **Save**.
3. Wait a minute or two. Your links will be:
   ```
   Survey:     https://YOUR-GITHUB-USERNAME.github.io/Stats-Capstone-Project/
   Dashboard:  https://YOUR-GITHUB-USERNAME.github.io/Stats-Capstone-Project/dashboard/
   ```

If the survey shows a yellow **Demo mode** banner, the script URL isn't in `index.html` yet. Demo mode works but saves nothing. The dashboard's **Use demo data** button always works, even before setup.

### Step 4: Test before you send it out

1. Open your survey link and take the survey **4 times** (an even number so the pairs come out even). To retake it on the same device, add `?reset` to the end of the link:
   ```
   https://YOUR-GITHUB-USERNAME.github.io/Stats-Capstone-Project/?reset
   ```
   Do at least one run on your phone.
2. On one run, try the Back button and the Edit buttons. On another, **quit halfway** (just close the tab).
3. Check the Sheet:
   - 4 rows showed up.
   - Each pair (pair 1, pair 2) has one A and one B.
   - The finished runs say `finished`, and the one you quit says `in progress` with the spot you stopped at.
   - Saves now happen about once a minute instead of on every screen, so a row can be up to a minute behind while someone is still taking it. It catches up the moment they submit or leave the page.
4. Open the dashboard link, type your password, and check that it shows the same 4 people. Tap **Everyone** to see the one who quit.
5. When everything looks right:
   - **Delete the test rows** in the Sheet (keep the header row).
   - In Apps Script, pick **resetCounter** from the dropdown at the top and click **Run**. Now the real survey starts at pair 1.
6. Send the regular survey link out.

### Things to remember

- **Never share the `?reset` link.** It lets people take the survey again.
- **Never share the dashboard password.** Anyone with it can see every answer. If it gets out, run **newDashboardPassword** in Apps Script to make a new one (the old one stops working right away).
- **If you change `Code.gs` later,** saving isn't enough. Go to **Deploy > Manage deployments**, click the pencil icon, set **Version** to **New version**, and click **Deploy**. The URL stays the same. If you skip this, the old code keeps running.
- The dashboard remembers your password on that device only. Tap **Forget password** on a shared computer when you're done.

---

## What each column in the Sheet means

**One row per person.** The row is created when they tap Start and keeps updating as they go, so people who quit still show up.

| Column | Meaning |
|---|---|
| `id` | Random anonymous ID |
| `group` | A or B |
| `pair` | Which pair they're in. Every pair has one A and one B. |
| `status` | `started` (tapped Start), `in progress`, or `finished` |
| `started_at`, `last_update`, `finished_at` | Timestamps |
| `total_secs` | Seconds actively on the survey. Time spent in another tab or app doesn't count. |
| `furthest_reached` | The furthest screen they got to |
| `last_screen` | Where they were last. For people who quit, this is where they quit. |
| `item_order` | The random order they saw the 8 pieces in |
| `back_count` | Times they went back (the Back button, or Edit on the review page) |
| `back_secs` | Seconds spent on screens they had already seen before |
| `review_secs` | Seconds on the review page |
| `review_edits` | Times they tapped Edit on the review page |
| `ai_use` | How often they use AI tools |
| `age_range` | Their age range |
| `seq` | Internal counter. Ignore it. |

**For each of the 8 pieces** (`joke_brother`, `story_lighthouse`, `poem_rain`, `review_umbrella`, `joke_plant`, `story_oak`, `poem_dog`, `review_alarm`):

| Column ending | Meaning |
|---|---|
| `_label` | The label this person saw: AI or Person |
| `_rating` | Their final rating, 1 to 10 |
| `_first_rating` | The first rating they picked before any changes |
| `_changes` | How many times they changed their rating |
| `_secs` | Total seconds on that piece, across every visit |
| `_visits` | How many times they saw that piece |
| `_position` | Where it showed up in their order, 1 to 8 |

## Which pieces get which label

| Piece | Type | Group A sees | Group B sees |
|---|---|---|---|
| joke_brother | Joke | AI | Person |
| story_lighthouse | Short story | Person | AI |
| poem_rain | Poem | AI | Person |
| review_umbrella | Product review | Person | AI |
| joke_plant | Joke | Person | AI |
| story_oak | Short story | AI | Person |
| poem_dog | Poem | Person | AI |
| review_alarm | Product review | AI | Person |

Every person sees each type once with each label. All 8 pieces were actually written by AI. The survey tells people this at the end.

## The difference (what the t-test uses)

For each finished person:

> **difference** = (average of their 4 ratings on "Person"-labeled pieces) − (average of their 4 ratings on "AI"-labeled pieces)

Positive means they rated the "Person" pieces higher. Because each person rated both labels, this is **paired** data: you run a paired t-test (a one-sample t-test on the differences) with H₀: μ_diff = 0. The dashboard shows this as the `difference` column in its table, and has the full test hidden under **Check your work** so you can do it yourself first.

## The two CSV downloads (on the dashboard)

Both downloads match what the dashboard is showing: **Finished only** or **Everyone**.

**Wide CSV** (`survey-wide.csv`): one row per person, with exactly the same columns as the Sheet (the tables above).

**Long CSV** (`survey-long.csv`): one row per person per piece (8 rows per person). Good for graphs by piece or type.

| Column | Meaning |
|---|---|
| `id` | The person's ID |
| `group` | A or B |
| `piece` | Which piece, like `poem_rain` |
| `type` | Joke, Short story, Poem, or Product review |
| `label` | The label they saw on it: AI or Person |
| `rating` | Their final rating, 1 to 10 |
| `first_rating` | Their first rating before any changes |
| `changes` | How many times they changed it |
| `secs` | Total seconds on it |
| `visits` | How many times they saw it |
| `position` | Where it was in their order, 1 to 8 |

## Things to mention in your limitations section

- People who chose to take it are not a random sample of everyone, so results only describe people like the ones who took it.
- Someone could take it twice on two different devices. The survey only blocks retakes on the same device.
- Groups are balanced by who **starts** the survey. If people quit, the finished counts in A and B can drift apart a little.
- Answers are stored in a Google Sheet in my own Google Drive. Only I can open the Sheet, and only someone with the dashboard password can see the answers on the dashboard.

---

## Running the tests (optional, needs a computer with Node.js)

You don't need this to run the survey. It's here so the code can be checked after changes.

```bash
npm test
```

It runs:
- `tests/code.test.js`: `Code.gs` on fake Google services (pairs, `seq` order, finished stays finished, protected columns, dashboard password).
- `tests/load.test.js`: 100 people at once, v1 vs v2 save counts.
- `tests/survey.test.js`: a headless browser clicks through the real survey (Back, Edit, reload, quit, submit, already-taken, `?reset`) and checks every tracked number.
- `tests/dashboard.test.js`: the dashboard with demo and live data, both CSVs, the t-test against worked examples, and screenshots.
