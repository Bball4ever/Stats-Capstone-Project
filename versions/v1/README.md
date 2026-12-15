# Stats Capstone Project: Quick Rating Survey

A one-link survey that tests whether a "Written by AI" label changes how people rate short pieces of writing.

- People open one link, tap Start, and get put in Group A or Group B in random pairs (every 2 people get one A and one B).
- They rate 8 pieces (2 jokes, 2 short stories, 2 poems, 2 product reviews) in a random order, from 1 to 10.
- They can go back to earlier pieces at any time, and they can edit any answer from the review page before submitting.
- Everything gets saved to a Google Sheet, including time on each piece, how often people go back, and where people quit.

## What's in here

| File | What it is |
|---|---|
| `index.html` | The survey itself. GitHub Pages hosts this. |
| `Code.gs` | The Google Apps Script that hands out groups and saves answers. It goes in your Google Sheet, **not** on GitHub (it's fine to keep a copy here though). |
| `README.md` | This guide. |

---

## Step 1: Set up the Google Sheet and script (about 10 minutes)

1. Go to **sheets.new** while signed into your Gmail. Name the sheet something like `Stats Capstone Responses`.
2. Click **Extensions > Apps Script**.
3. Delete the starter code, paste in everything from `Code.gs`, and click the **Save** icon.
4. Click **Deploy > New deployment**.
5. Click the gear icon next to "Select type" and choose **Web app**.
6. Set:
   - **Execute as:** Me
   - **Who has access:** Anyone
7. Click **Deploy**. Google will ask for permission:
   - Click **Authorize access** and pick your account.
   - If you see "Google hasn't verified this app," click **Advanced**, then **Go to (your project name)**. This is normal for a script you made yourself.
8. Copy the **Web app URL**. It starts with `https://script.google.com/macros/s/` and ends with `/exec`.

The Sheet gets a tab called **Responses** the first time someone taps Start.

## Step 2: Put the survey on GitHub

1. Create a new repository named **Stats Capstone Project**. GitHub turns the spaces into dashes, so it becomes `Stats-Capstone-Project`.
   - Make it **Public**. GitHub Pages is only free for public repos.
2. Upload `index.html` (and `README.md` and `Code.gs` if you want them in there too).
3. Open `index.html` on GitHub, click the pencil icon to edit, and find this line near the top of the `<script>` section:
   ```js
   const SCRIPT_URL = "PASTE_YOUR_SCRIPT_URL_HERE";
   ```
   Replace `PASTE_YOUR_SCRIPT_URL_HERE` with your Web app URL from Step 1. Keep the quotes. Commit the change.
4. Go to **Settings > Pages**. Under "Build and deployment," set Source to **Deploy from a branch**, branch **main**, folder **/ (root)**, and click **Save**.
5. Wait a minute or two. Your survey link will be:
   ```
   https://YOUR-GITHUB-USERNAME.github.io/Stats-Capstone-Project/
   ```

If the page shows a yellow **Demo mode** banner, the script URL isn't pasted in correctly yet. Demo mode works but saves nothing.

## Step 3: Test before you send it out

1. Open your link and take the survey **4 times** (an even number so the pairs come out even). To retake it on the same device, add `?reset` to the end of the link:
   ```
   https://YOUR-GITHUB-USERNAME.github.io/Stats-Capstone-Project/?reset
   ```
   Do at least one run on your phone.
2. On one run, try the Back button and the Edit buttons. On another, quit halfway.
3. Check the Sheet:
   - 4 rows showed up.
   - Each pair (pair 1, pair 2) has one A and one B.
   - The finished runs say `finished`, and the one you quit says `in progress` with the spot you stopped at.
4. When everything looks right:
   - **Delete the test rows** (keep the header row).
   - In Apps Script, pick **resetCounter** from the function dropdown at the top and click **Run**. Now the real survey starts at pair 1.
5. Send the regular link out. **Never share the `?reset` link.**

## If you change Code.gs later

Saving isn't enough. Go to **Deploy > Manage deployments**, click the pencil icon, set **Version** to **New version**, and click **Deploy**. The URL stays the same. If you skip this, the old code keeps running.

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

## Things to mention in your limitations section

- People who chose to take it are not a random sample of everyone, so results only describe people like the ones who took it.
- Someone could take it twice on two different devices. The survey only blocks retakes on the same device.
- Groups are balanced by who **starts** the survey. If people quit, the finished counts in A and B can drift apart a little.
