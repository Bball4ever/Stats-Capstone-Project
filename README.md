# Stats Capstone Project: Quick Rating Survey

A one-link survey that tests whether a "Written by AI" label changes how people rate short pieces of writing.

- People open one link, tap Start, and a coin flip puts them in Group A or Group B.
- They rate 8 pieces (2 jokes, 2 short stories, 2 poems, 2 product reviews) in a random order, from 1 to 10.
- They can go back to earlier pieces at any time, and they can edit any answer from the review page before submitting.
- Everything gets saved through a Google Form into a Google Sheet in your Google Drive, including time on each piece, how often people go back, and where people quit.
- A dashboard turns the Sheet into counts, a quit funnel, graphs, CSV downloads, and a hidden "Check your work" paired t-test.
  - Graphs: mean rating by label, each person's difference, a simulation (randomization) test, a sign test, whether the result held steady as more people answered, how good each piece is ignoring the label, a boxplot for checking conditions, how the 1–10 ratings were spread, age vs. AI use, the difference for each age and AI use (with a multiple regression), generous vs. harsh raters, a check of whether people quit more in one group, Group A vs. Group B, each type, each piece, rating by position, the first piece only, early vs. late pieces, whether the first piece's label changed the rest, ratings after the same label vs. after a switch, difference by AI use and by age, time per piece, going back, and 4 "extra patterns" (below). Every graph has a "Show the numbers" table with n, mean, SD, SE, 95% CI, median, min, max, and t-tests or trend-line stats where they fit.
  - A **Main result** box at the top, and a colored badge on every graph, say in bold whether the result is statistically significant or could be just luck.
  - **Choose which graphs to show** (checkboxes, a Hide button on each graph, and an "Only statistically significant" button), then **Download report** at the bottom for a file with just those graphs, ready to print or save as a PDF.
  - Under every graph, **What does this mean?** explains the result in plain words and says whether it's statistically significant.
  - The graphs include 4 "extra patterns": what people changed when they went back (first vs. final rating, by label), going back vs. each person's difference, time spent vs. rating (with a trend line for each label), and time spent vs. rating with both labels together (one trend line). These show association only, since people chose how long to spend and whether to go back.

What changed and why: [CHANGELOG.md](CHANGELOG.md).

## What's in here

| File | What it is |
|---|---|
| `index.html` | The survey itself. GitHub Pages hosts this. |
| `dashboard/index.html` | The dashboard. It's at your survey link + `dashboard/`. |
| `dashboard/forms-data.js` | Turns the Sheet's rows (pasted or a CSV file) into one row per person. The dashboard uses it. |
| `README.md` | This guide. |
| `CHANGELOG.md` | What changed in each version. |
| `versions/v1/` | The original v1 files, untouched. |
| `tests/` | Automated tests. You don't need these to run the survey. |

---

## How saving works

There's no Google Apps Script anymore. Instead:

1. Your Google Form has one question, `data`.
2. When the survey saves, it fills in that form behind the scenes. Everything about the person goes into that one answer as packed-up text (JSON).
3. The form puts each save into your Google Sheet as a new row. One person makes about 4 rows: a save when they start, about once a minute while they go, one when they leave the tab, and one when they submit.
4. You copy the Sheet and paste it into the dashboard. It keeps the newest save for each person, so you get one row per person with all the columns below.

The Sheet itself is hard to read because of the packed-up text. Use the dashboard, or its **wide CSV** download for a normal, readable spreadsheet.

## Setup (all in the browser on your Chromebook)

### Step 1: The Google Form (done)

Already done, and the survey is already pointed at your form. For the record, the form has:
- One **Paragraph** question named `data`, not required
- **Collect email addresses:** Do not collect. **Limit to 1 response:** off
- Published so **anyone with the link** can respond
- Linked to a Google Sheet (Responses tab, **Link to Sheets**)

The two settings that connect the survey to the form are near the top of the `<script>` section in `index.html`:
```js
const FORM_ID = "1FAIpQLSe...";
const FORM_FIELD = "entry.1273580592";
```
Both come from the form's **⋮ > Get pre-filled link**, which looks like `https://docs.google.com/forms/d/e/FORM_ID/viewform?usp=pp_url&FORM_FIELD=test`. **Don't delete the `data` question or make a new form**: that changes these numbers, and saves would stop arriving. (If you ever do, send Claude the new pre-filled link.) Renaming the form or the question is fine.

### Step 2: Turn on GitHub Pages

1. In this repo, go to **Settings > Pages**.
2. Under "Build and deployment," set Source to **Deploy from a branch**, branch **main**, folder **/ (root)**, and click **Save**.
3. Wait a minute or two. Your links will be:
   ```
   Survey:     https://bball4ever.github.io/Stats-Capstone-Project/
   Dashboard:  https://bball4ever.github.io/Stats-Capstone-Project/dashboard/
   ```

### Step 3: Test before you send it out

1. Open your survey link and take the survey **4 times**. To retake it on the same device, add `?reset` to the end of the link:
   ```
   https://bball4ever.github.io/Stats-Capstone-Project/?reset
   ```
   Do at least one run on your phone.
2. On one run, try the Back button and the Edit buttons. On another, **quit halfway** (just close the tab).
3. Open the Google Sheet linked to your form. New rows should show up (several per run) with a long `{"v":2,"id":...}` text in the `data` column.
4. Open the dashboard and load your answers:
   - In the Sheet, click any cell, then press **Ctrl+A** (select all) and **Ctrl+C** (copy).
   - On the dashboard, click in the big box, press **Ctrl+V** (paste), and click **Show my answers**.
   - Check: 4 people started, 3 finished. Tap **Everyone** to see the one who quit and where they stopped.
   - (If downloading works for you, **File > Download > Comma-separated values (.csv)** and **Open a CSV file** does the same thing.)
5. When everything looks right, **delete the test rows** in the Sheet: click the row numbers on the left (click the first, Shift+click the last), right-click, **Delete rows**. Keep row 1 (the header). Also, in the form's **Responses** tab, click **⋮ > Delete all responses** so the form's own summary starts fresh.
6. Send the regular survey link out.

### Things to remember

- **Never share the `?reset` link.** It lets people take the survey again.
- **Keep the form accepting responses** (the **Accepting responses** switch in the form's Responses tab). If it's off, saves silently stop arriving.
- **Don't share the Sheet or the form's edit link.** The survey link only lets people answer, not see answers.
- To see new answers on the dashboard, click **Load newer answers** and copy and paste from the Sheet again. The dashboard reads what you paste on your device and doesn't upload or keep it.

---

## What each column means

These are the columns on the dashboard and in the **wide CSV** download (the same columns the v1 Sheet had).

**One row per person.** Their first save happens when they tap Start, and it keeps updating as they go, so people who quit still show up.

| Column | Meaning |
|---|---|
| `id` | Random anonymous ID |
| `group` | A or B (a coin flip for each person) |
| `pair` | Always blank in this version. v1 handed out groups in balanced pairs, which needs a script. |
| `status` | `in progress` or `finished` |
| `started_at`, `last_update`, `finished_at` | Timestamps (from the survey taker's device clock, in UTC) |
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
| `seq` | Internal counter: how many saves they made. Ignore it. |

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

**Wide CSV** (`survey-wide.csv`): one row per person, with the columns in the tables above.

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
- Each person's group was a coin flip, so Group A and Group B can end up somewhat different sizes. Every person still rated both labels, so the paired comparison isn't affected much.
- The answers pass through Google Forms and are stored in a Google Sheet in my own Google Drive. Only I can open it.
- Anyone with the survey link could, in theory, send made-up answers straight to the form. The dashboard skips anything that isn't shaped like a real save, but it can't spot a fake that looks real.

---

## Running the tests (optional, needs a computer with Node.js)

You don't need this to run the survey. It's here so the code can be checked after changes.

```bash
npm test
```

It runs:
- `tests/forms-data.test.js`: turning the Sheet's rows into one row per person (newest save wins, finished stays finished, junk rows skipped), from a CSV or from text pasted out of Sheets.
- `tests/load.test.js`: 100 people at once, v1 vs v2 save counts, and every person rebuilt correctly from the CSV.
- `tests/survey.test.js`: a headless browser clicks through the real survey (Back, Edit, reload, quit, submit, no internet, already-taken, `?reset`) and checks every tracked number. Saves go to a fake copy of the form, never the real one.
- `tests/dashboard.test.js`: the dashboard with demo data, pasted Sheet text and a Sheet CSV, both CSV downloads, the t-test against examples worked by hand, and screenshots.
