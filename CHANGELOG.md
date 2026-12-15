# Changelog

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
