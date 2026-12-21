# Changelog

## v2.1: Google Forms instead of Apps Script (December 2026)

Google wouldn't let the project's Google account use Apps Script, so v2.1 saves answers
through a Google Form instead. No script, no passwords, nothing to deploy.

### Survey (`index.html`)
- Each save fills in the Google Form's one `data` question with all the tracked fields (as JSON). The form adds a row to its linked Google Sheet.
- The pieces, labels, wording, screens, tracked fields and save timing (Start, about once a minute, leaving the tab, Submit) are the same as v2.
- **Groups are now a fair coin flip for each person.** Balanced pairs need something that remembers who already got A or B, and a form can't do that. The `pair` column is now blank.
- Start no longer needs the internet. If Submit can't reach the form, it tries once more, and if that fails it tells the person to tap Submit again (same as v1).
- Each save also carries the person's group, start time and save time, because there's no script to fill those in anymore.

### Dashboard: time spent vs. rating, both labels together (version 2.12)
- New graph in **Extra patterns**, right after the existing time vs. rating graph: one dot per rated piece and **one trend line for all ratings**, whatever the label. It has a badge, a "What does this mean?" box (with a quick look at ratings for faster vs. slower pieces) and the trend-line numbers.

### Dashboard: 7 more graphs (version 2.11)
- **The label effect** has 3 new graphs:
  - **How many people rated “Person” higher? (sign test):** an exact binomial test of how many people leaned each way, compared with 50/50 coin flips.
  - **Does the result hold steady as more people answer?:** the average difference and its 95% CI after each new person, in the order they finished, with a line where it became significant for good.
  - **How good each piece is, ignoring the label:** each piece's average from everyone. It also splits the Group A vs. Group B gap into how good the pieces are and the label effect.
- **New section, "The order people saw things in."** The order was random, so these graphs can show cause and effect. It holds the position graph (moved here) and 4 new ones:
  - **Only the first piece each person saw:** before anyone could notice that the labels change (two-sample t-test).
  - **Does the label matter more early or late?:** each person's gap in their first 4 pieces vs. their last 4 (paired t-test).
  - **Did the first piece's label change how they rated the rest?:** people split by their first label, comparing their gap and their average on the other 7 pieces.
  - **After the same label vs. after a switch:** ratings right after a piece with the same label vs. the other label, for each label.
- Each new graph has a significance badge, a "What does this mean?" box and full number tables, and shows up in the chooser and the report.

### Dashboard: wording fix (version 2.10.1)
- Very small p-values now read "p < 0.001" instead of "p = < 0.001" under the Mean rating by label graph and in a few hover tips.

### Dashboard: run the simulation again (version 2.10)
- The **Simulation** graph has a **Run a new simulation** button. Each press flips 10,000 new sets of pretend coins, so the p-value moves a little each time. A "Your runs so far" line lists every run and says whether they all point to the same answer.
- **Back to the original** brings back the first result. With 14 or fewer people, that one is exact: it checks every possible coin flip, so it never changes.
- The downloaded report shows whichever run is on screen.

### Dashboard: choose graphs, and download a report (version 2.9)
- **Choose which graphs to show**: a panel at the top of the Graphs section with a checkbox for every graph (and for Counts, Where people quit, the Main result box and Check your work), a dot showing whether each is statistically significant, and **Show all**, **Hide all** and **Only statistically significant** buttons. Every graph also has its own **Hide** button. Choices are remembered on the device.
- **Download report** (at the bottom): one .html file with the title you type and everything currently shown, with every explanation and number table opened up. It leaves out "Everyone's data". It always uses light colors, and its **Print / Save as PDF** button prints one graph per row with tables that fit the page.

### Dashboard: quitting check and generous vs. harsh raters (version 2.8)
- **Did people quit more in one group?** (new "Checking the experiment" section): the share of each group who finished, out of everyone who finished or quit, with a two-proportion z-test. It always counts everyone, even when showing "Finished" only. A green badge means quitting probably didn't bias the results; an amber warning means it might have.
- **Generous vs. harsh raters**: each person's overall average rating vs. their difference, with a trend line and a note about the ceiling (people who rate everything 9 or 10).

### Dashboard: 5 more graphs (version 2.7)
- **Simulation test**: re-flips each person's Group A/B coin (which swaps all their labels) to show what results look like if the label didn't matter, and where your real result falls. Exact (every possible coin flip) for up to 14 people, otherwise 10,000 simulations. Its p-value doesn't need the data to be bell-shaped.
- **Boxplot of each person's difference**, with the five-number summary, outliers, and a check of the t-test's Normal / large sample condition.
- **How the 1 to 10 ratings were spread**, by label.
- **Age vs. AI use**: a grid of counts with a Spearman rank correlation.
- **The difference for each age and AI use**: a colored grid, plus a multiple regression that separates age from AI use (to spot confounding).

### Dashboard: ✓ / ✗ next to each item (version 2.6)
- On the graphs that test several things at once (each piece, each type, Group A and B, each AI-use and age group), every one is marked right on the graph: a green **✓** if it's statistically significant, an amber **✗** if it could be just luck, or **–** if there isn't enough data. The p-value is shown next to it where there's room, and a key sits under the graph.
- The badge at the top of those graphs is now a short count ("1 of 2 groups is statistically significant") instead of a list of names.

### Dashboard: significance badges and a main-result box (version 2.5)
- A bold, colored badge under every graph's title says whether it's **statistically significant (unlikely to be just luck)** in green or **not significant (could be just luck)** in amber, with the p-value. Graphs about things people chose add "association, not cause and effect"; the going-back count says it has no test.
- A **Main result** box at the top of the Graphs section states the label effect and whether it's significant, in one sentence.

### Dashboard: "What does this mean?" under every graph (version 2.4)
- Each graph has a **What does this mean?** box right under it, written from the data each time: what the graph shows in plain words, whether it's statistically significant (and what that does and doesn't mean), the 95% confidence interval, effect size, and warnings about small groups, running many tests at once, and association vs. causation.

### Dashboard: difference on the main graph (version 2.3.1)
- "Mean rating by label" draws the difference between the two means as a colored line labeled "difference +X.XX", with the 95% CI and paired t-test p-value written underneath, and a "Difference (Person − AI)" row in its table.

### Dashboard: more graphs and full stats (version 2.3)
- New graphs: **the difference in Group A and in Group B** (with a two-sample t-test comparing them), **each piece by label** (with a two-sample t-test per piece), **rating by position** (1st to 8th piece seen, with a trend line), and **average difference by age**.
- Every graph's "Show the numbers" now has n, mean, SD, SE, 95% CI, median, min and max. Difference tables add a t-test against 0 (t, df, p-value) and Cohen's d; per-type differences get a paired t-test; trend lines get slope, SE, 95% CI, t, df, p-value, intercept, r and r².
- 95% confidence-interval error bars on every bar chart.
- A "What do these mean?" box explaining each stat, with a warning that many p-values means some will be under 0.05 by luck.
- Graphs are grouped into "The label effect", "Who it affected most" and "Extra patterns".

### Dashboard: extra-pattern graphs (version 2.2)
- **What people changed when they went back**: every changed rating, first vs. final, split by label (went up, went down, changed then back to the same), with a list of every change.
- **Going back vs. each person's difference**: one dot per person, with a trend line and r.
- **Time spent vs. rating**: one dot per rated piece, with a trend line for each label, given as "points per 10 extra seconds".
- These are labeled as association, not cause and effect.

### Survey: share message on the last screen
- After the debrief (and on the "already taken" screen) there's a box asking people to send the survey to **2 friends who haven't taken it yet**, with a ready-made message and a **Copy message** button.
- The message says it's for a friend's stats project, has the plain survey link, and asks the next person to pass it on without saying what it's about. It never mentions AI or labels.
- The debrief text itself is unchanged.

### Survey: bigger, brighter labels
- The "Written by AI" / "Written by a person" label is now a big colored banner above each piece (blue with a 🤖 for AI, orange with a 🧑 for a person), with a matching colored bar beside the text and a short pop-in when each piece appears. The review page shows the labels in the same colors.
- Both labels are exactly the same size, shape and style, so the only differences between them are the words, the icon and the color. Blue and orange were picked because they're equally bright, don't mean "good" or "bad" the way green and red do, and are easy to tell apart for colorblind people.

### Dashboard (`dashboard/index.html` and new `dashboard/forms-data.js`)
- Instead of a password, you download your Sheet as a CSV and click **Open CSV**. The file is read in your browser; nothing is uploaded or kept.
- `forms-data.js` turns the Sheet's rows (several saves per person) into one row per person with the v1 columns. It follows the v1 script's rules: the newest save wins, finished stays finished, and it works out `started_at`, `last_update` and `finished_at`. It skips anything that isn't a real save (like a test answer or a blank row).
- The "pairs" count is replaced by how many people started in Group A vs. Group B.
- The text of any answer is always shown as plain text, and formulas are turned into plain text in the CSV downloads.

### Dashboard: paste instead of download
- You can copy the whole Sheet (Ctrl+A, Ctrl+C) and paste it into the dashboard, so you don't need to download a CSV. Opening a CSV file still works too.
- **Load newer answers** goes back to the paste box.

### Removed
- `Code.gs` and its tests. The Apps Script version is still in the git history (commit `7663e78`) in case you ever get a teacher's or school account that can run Apps Script.

### Tests
- New `tests/forms-data.test.js`. The survey, dashboard and load tests now use a fake copy of the Google Form. Run with `npm test`.

## v2 (December 2026)

### New: dashboard (`dashboard/index.html`)
- Lives at your survey link + `dashboard/`.
- Asks for a dashboard password the first time (made by `setup()` in Apps Script). It's saved on that device only, there's a **Forget password** button, and it's only ever sent to your own Apps Script.
- **Use demo data** button shows realistic made-up responses, so you can look around before anyone takes the survey.
- **Refresh** button, a "last loaded" time, and a **Finished only** (default) / **Everyone** switch.
- Sections:
  1. Live counts: started, finished, not finished (still going vs. likely quit), completion rate, finished in A vs. B, pairs.
  2. Where people quit: a funnel of how many people reached each step, plus a list of everyone who hasn't finished and where they stopped.
  3. Six graphs: mean rating by label (with each person as a dot and a 95% CI), mean rating by label for each type, a dot plot of each person's difference, average seconds per piece by label, average difference by AI use, and how many times people went back. Tap or hover for details; each has a "Show the numbers" table.
  4. A sortable table of everyone, with **wide** and **long** CSV downloads.
  5. "Check your work: paired t-test," closed by default: n, mean difference, SD, SE, t, df, two-sided p-value (from the real t-distribution), 95% CI, and the conditions in plain words.

### Survey (`index.html`): saves less often
- The pieces, labels, wording, screens and tracked fields are exactly the same as v1.
- v1 saved on every screen change (about 12 to 17 saves per person). v2 saves when someone starts, at most about once a minute while they move around, when they leave or hide the tab (marked `leaving: true`), and on Submit. That's about 4 to 5 saves per person.
- If a save is held back, it goes out as soon as the minute is up, so the Sheet is never more than about a minute behind.

### Apps Script (`Code.gs`)
- All v1 rules are the same: random pairs, `seq` ordering, finished never goes back to in progress, protected columns, and the same id asking twice gets the same group.
- New `setup()`: makes the Responses tab and your dashboard password. Also `showDashboardPassword()` and `newDashboardPassword()`.
- New: the dashboard can read all rows, but only with the right password.
- Safer saving: text from the page that starts with `=`, `+`, `-` or `@` is stored as plain text (so it can never run as a formula in your Sheet), and very long text is cut to 500 characters.

### Changed from the original v2 plan
The original v2 plan (in `claude-code-prompt.md`) stored answers in a private GitHub repo instead of a Google Sheet. That needed a second repo and two GitHub tokens that only you could create. To keep your setup as short as possible, v2 keeps the Google Sheet. The setup is now just the Apps Script and turning on GitHub Pages, with no tokens and no second repo. The dashboard, save throttling and tests from the plan are all included.

### Tests (`tests/`)
- Apps Script logic, a 100-person load test, a headless-browser click-through of the survey, and dashboard checks (including the t-test against examples worked by hand). Run with `npm test`.

## v1
- The original survey, script and README. Kept unchanged in `versions/v1/`.
