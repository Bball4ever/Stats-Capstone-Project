# Does the label change the rating?

*AP Statistics capstone report (draft), December 21, 2026*

## Summary

People rated writing **1.16 points higher** on a 1 to 10 scale when it was labeled "Written by a person" than when it was labeled "Written by AI". The paired t-test gave t = 7.14, df = 76, p < 0.001, with a 95% CI of 0.84 to 1.48 points. In reality, all 8 pieces were written by AI.

I built an online survey where each person read and rated 8 short pieces: 2 jokes, 2 short stories, 2 poems and 2 product reviews. Every piece showed a label, either "Written by AI" or "Written by a person". A coin flip put each person in Group A or Group B, and the two groups saw opposite labels on every piece. 87 people started the survey and 77 finished it.

The labels were assigned at random, so this is an experiment, and I can conclude that the label **caused** the higher ratings. The people who took it were not a random sample, so the result only applies to people like the ones who took my survey.

## Introduction

**Investigative question:** Does labeling a piece of writing "Written by AI" instead of "Written by a person" change how much people like it?

AI tools can now write jokes, stories, poems and reviews that are hard to tell apart from human writing. More and more writing online comes with a note saying AI made it. I wanted to know whether that note by itself changes how people judge the writing, even when the writing is exactly the same.

This is a question about **causation**, not just association. To answer it, I ran an experiment. I controlled which label each person saw by random assignment, and kept everything else the same.

**Hypotheses** (for the main test):

- H₀: μ_diff = 0. On average, the label makes no difference to ratings.
- Hₐ: μ_diff ≠ 0. On average, the label changes ratings.

μ_diff is the true mean, for people like the ones who took the survey, of this difference: (a person's average rating of the "Person" pieces) − (their average rating of the "AI" pieces). I used a significance level of α = 0.05. My prediction was that people would rate the "Person" pieces higher.

## How I set up the experiment

I made the survey as a website that works on phones and computers, so I could send one link to everyone. Each person's answers were saved to a Google Form, which put them into a Google Sheet. I did the statistics with a dashboard I built for this project.

### The 8 pieces

All 8 pieces were written by AI. Every piece got the "AI" label in one group and the "Person" label in the other. So each person saw 4 pieces with each label, including one of each label for every type.

| Piece | Type | Label in Group A | Label in Group B |
| --- | --- | --- | --- |
| Little brother | Joke | AI | Person |
| Houseplant | Joke | Person | AI |
| Lighthouse | Short story | Person | AI |
| Oak tree | Short story | AI | Person |
| Rain | Poem | AI | Person |
| Dog | Poem | Person | AI |
| Umbrella | Product review | Person | AI |
| Alarm clock | Product review | AI | Person |

The full text of every piece is in the appendix.

### What each person did

1. Read a start page saying they would rate 8 short pieces of writing, that it takes about 3 minutes, and that it is anonymous. The page did not mention AI or labels.
2. Rated each piece from 1 ("not for me") to 10 ("loved it"). Above each piece was a large, brightly colored label: blue for "Written by AI" and orange for "Written by a person".
3. Answered two questions: how often they use AI tools like ChatGPT or Claude, and their age range.
4. Checked their answers on a review page, where they could change any rating, then pressed Submit.
5. Read a short explanation of what the survey was really testing, and was asked not to tell anyone who hadn't taken it yet.

### How randomness was used

- **Random assignment to groups:** a coin flip, done by the computer, put each person in Group A or Group B.
- **Random order:** each person saw the 8 pieces in their own random order, so no piece or label was always first or last.

### Why I designed it this way

- **Matched pairs: each person is their own comparison.** Every person rated pieces with both labels, so I compared each person's "Person" ratings with their own "AI" ratings. This removes differences between people, like some people being more generous raters.
- **Two groups with opposite labels.** Some pieces might simply be better than others. Every piece had each label for about half the people, so piece quality balances out, and only the label is left to explain a difference.
- **Same kind of writing, only the label changes.** All 8 pieces were written by AI, so who really wrote them can't explain a difference between the labels.
- **Participants didn't know what was being tested** until the end, so they couldn't try to rate the "right" way.

### What the survey recorded

For each person, the survey recorded:

- their group
- each rating, plus their first rating if they changed it
- the order they saw the pieces in
- the seconds spent on each piece
- how many times they went back
- their AI use and age range

It did not collect names or email addresses. It also blocked people from taking it twice on the same device.

### Test run

Before sending the survey out, I had one person take it to check that it worked and that the answers were saved. I then deleted that response, because she knew what I was testing.

## How the experiment was carried out

87 people started the survey and 77 finished it (89%). The first responses came in on December 17, 2026, and I analyzed the data on December 21, 2026.

### Who took it

I texted the link to family and friends, and it was also posted on my mom's Facebook page. At the end of the survey, a share box asked each person to copy a message and send it to 2 friends who hadn't taken it yet, without saying what it was about. This makes it a **convenience sample** (plus a snowball sample, from people sharing it), not a random sample.

The 77 people who finished ranged in age from under 18 to 65 or older. The largest age groups were:

- 35 to 49: 28 people
- under 18: 21 people
- 25 to 34: 13 people

Their AI use ranged from never (10 people) to every day (23 people).

### Groups and quitting

| Group | Started | Finished | Quit | Finished % |
| --- | --- | --- | --- | --- |
| Group A | 48 | 42 | 6 | 88% |
| Group B | 39 | 35 | 4 | 90% |
| Total | 87 | 77 | 10 | 89% |

The coin flip gave the two groups similar sizes. Most people who quit stopped on the first or second piece. The two groups finished at about the same rate (two-proportion z-test, z = −0.33, p = 0.744), so quitting probably didn't bias the results. This test is only rough, because fewer than 10 people quit in each group.

Only the 77 people who finished are used in the results. Each of them gave 8 ratings, for 616 ratings in all.

## Results

### Main result: paired t-test

**State.** I want to know whether the label changes ratings. The parameter is μ_diff, the true mean of (average "Person" rating − average "AI" rating) for people like the ones who took the survey.

- H₀: μ_diff = 0
- Hₐ: μ_diff ≠ 0
- α = 0.05

**Plan.** I used a paired t-test, because each person rated pieces with both labels. Conditions:

- **Random:** the labels were assigned by random assignment (a coin flip for each person's group). ✔
- **Normal / large sample:** n = 77 ≥ 30, so the sampling distribution of x̄_diff is approximately normal by the Central Limit Theorem. The differences are also roughly symmetric (skewness −0.27) with no outliers by the 1.5 × IQR rule (see the boxplot). ✔
- **Independent:** each person counts once, and their answers don't depend on anyone else's. The sample is less than 10% of all people like the ones who took it. ✔

**Do.**

| | n | Mean | SD | 95% CI |
| --- | --- | --- | --- | --- |
| "AI" label (each person's average) | 77 | 5.67 | 1.84 | 5.25 to 6.08 |
| "Person" label (each person's average) | 77 | 6.82 | 1.75 | 6.43 to 7.22 |
| Difference (Person − AI) | 77 | 1.16 | 1.42 | 0.84 to 1.48 |

- t = x̄_diff ÷ (s_diff ÷ √n) = 1.1591 ÷ (1.4240 ÷ √77) = 1.1591 ÷ 0.1623 = **7.14**
- df = 76
- p-value < 0.0001
- 95% CI = x̄_diff ± t* × SE = 1.1591 ± 1.9917 × 0.1623 = **0.84 to 1.48 points**
- Effect size: Cohen's d = 1.16 ÷ 1.42 = 0.81, a large effect.

**Conclude.** p < 0.0001 is less than α = 0.05, so I reject H₀. There is convincing evidence that the label changes ratings. Because the labels were randomly assigned, the label **caused** the difference: people rated pieces labeled "Written by a person" between 0.84 and 1.48 points higher, on average, than the same kind of pieces labeled "Written by AI". The confidence interval doesn't include 0, which agrees with the test.

### Other tests that back up the main result

| Check | Result | p-value |
| --- | --- | --- |
| Simulation (randomization) test: 10,000 pretend surveys with re-flipped groups | 0 of 10,000 were as far from 0 as +1.16 | < 0.001 |
| Sign test: how many people favored each label | 57 of 72 people (79%) rated "Person" higher; 15 rated "AI" higher; 5 had no difference | < 0.001 |
| Group A alone | +1.62 points (n = 42) | < 0.001 |
| Group B alone | +0.61 points (n = 35) | 0.017 |
| Jokes | +1.29 points | 0.001 |
| Short stories | +0.94 points | 0.004 |
| Poems | +1.00 points | 0.002 |
| Product reviews | +1.42 points | < 0.001 |

- **The simulation agrees with the t-test** and doesn't need the data to be bell-shaped.
- **The sign test is the easiest way to say it:** about 4 out of 5 people who had a preference liked the "Person" pieces more.
- **Every type of writing showed the effect.** It was biggest for product reviews and smallest for short stories.
- **The result held steady.** It was statistically significant the whole time responses came in, from the first 5 people on. At every checkpoint from 15 people to 77, the average difference was between +1.07 and +1.35 points. The 95% CI got narrower, from 1.78 points wide after 10 people to 0.65 points wide after 77.

### Why Group A and Group B had different gaps

Both groups rated the "Person" pieces higher, but Group A's gap (+1.62) was bigger than Group B's (+0.61). The difference between the groups was statistically significant: two-sample t-test, difference +1.01, p = 0.002.

The reason is piece quality. Ignoring the labels, the 4 pieces that Group A saw labeled "Person" were rated 0.51 points higher than the other 4 (p = 0.002). In Group A, the label and the better pieces pushed in the same direction. In Group B, they pushed against each other. This is exactly why I used two groups with opposite labels. When the two groups are averaged so that piece quality cancels out, the label effect is still **+1.11 points** (95% CI 0.80 to 1.42, p < 0.001).

The best-liked piece overall was Dog (poem, 7.00), and the least-liked was Oak tree (short story, 5.30).

### Each piece

7 of the 8 pieces scored higher with the "Person" label. The only exception was Rain (poem, −0.10). Three pieces were statistically significant on their own:

- Dog: +1.99, p < 0.001
- Umbrella: +1.87, p = 0.002
- Houseplant: +1.66, p = 0.011

Each piece compares different people (Group A vs. Group B), so these tests have less power than the main paired test. With 8 tests, one could also be significant just by luck.

## Extra findings

The order of the pieces was random, so findings about order are causal too. Age, AI use and time spent were not assigned, so findings about them are **association only**.

| Question | Result | p-value | Significant? |
| --- | --- | --- | --- |
| Did ratings change from the 1st piece to the 8th? | Went up 0.15 points per position (5.64 for the 1st, 6.31 for the 8th) | 0.002 | Yes |
| First piece only, before seeing both labels | "Person" 5.76 vs. "AI" 5.53 (+0.23) | 0.697 | No |
| Did the label matter more early (pieces 1–4) or late (5–8)? | +1.07 early, +1.31 late | 0.514 | No |
| Did the first piece's label change the gap on the other 7? | +0.85 if "AI" came first, +1.58 if "Person" came first | 0.050 | Borderline |
| Did the first piece's label change average ratings of the other 7? | 6.70 if "AI" came first, 5.86 if "Person" came first | 0.034 | Yes |
| Ratings right after the same label vs. after a switch | Gap +1.51 after the same label, +1.06 after a switch | 0.685 (AI), 0.295 (Person) | No |
| Did AI use change the gap? | −0.18 points per step up in AI use | 0.110 | No |
| Did age change the gap? | −0.01 points per age group | 0.892 | No |
| Generous vs. harsh raters | No relationship (r = −0.07) | 0.555 | No |
| Time spent on "AI" vs. "Person" pieces | 19.3 vs. 20.1 seconds | 0.428 | No |
| Time spent vs. rating (all ratings) | −0.22 points per 10 extra seconds (r = −0.14) | < 0.001 | Yes, association |
| Changing ratings when going back | 13% of "AI" ratings changed vs. 9% of "Person" ratings | 0.340 | No |

What stands out:

- **People warmed up.** Ratings rose by about 1 point from the first piece to the last. Every label appeared early and late equally often, so this doesn't bias the main result.
- **The first piece alone wasn't significant.** It uses only 1 rating per person, so it has much less data, but it still points in the same direction as the main result.
- **The first label may have set the tone.** People who saw "Person" first had a bigger label gap on the rest (p = 0.050, right on the edge) and rated the rest lower overall (p = 0.034). This was random, so it's causal, but with this many tests it could be luck. It would be worth testing again with more people.
- **The label worked about the same for everyone.** It didn't depend on age, AI use, or whether someone was a generous or harsh rater. Every AI-use group rated "Person" pieces higher. Age and AI use were not related to each other (Spearman r = −0.05, p = 0.692), so one isn't hiding the other.
- **Longer time went with lower ratings,** but the relationship was weak (r = −0.14, so time explained only 2% of the variation). It's association only: people chose how long to spend, and a confusing piece might take longer and also be liked less.

## Conclusion

The label changed how much people liked the writing. The same AI-written pieces were rated **1.16 points higher on average** (95% CI 0.84 to 1.48) when labeled "Written by a person" than when labeled "Written by AI" (p < 0.001). Because the labels were assigned at random, the label caused this difference. The result showed up in both groups, in all 4 types of writing, in 7 of 8 pieces, and in a simulation test and a sign test, and it stayed steady as more people answered.

### Limitations

- **Not a random sample.** People found the survey through my family, friends and Facebook, and then through each other. The results describe people like them, not everyone. For example, there were only 1 person aged 18 to 24 and 6 people aged 65 or older.
- **Small subgroups.** Some age and AI-use groups had fewer than 15 people, so the results for those groups are uncertain.
- **Many tests.** I ran many extra tests. At α = 0.05, about 1 in 20 tests can look significant by luck, so the main paired t-test is the result to trust most.
- **Retakes.** The survey only blocked retakes on the same device, so someone could have taken it twice on two devices.
- **Word of mouth.** Some people may have heard what the survey was about before taking it, even though everyone was asked not to share it.
- **Only 8 short pieces.** The pieces were short and all AI-written. Results might be different for longer writing or for writing really done by people.

### Next steps

- Survey a larger, random sample, such as randomly chosen students at my school.
- Test whether the first label really changes how people rate the rest.
- Use more pieces, including some really written by people.

## Appendix A: Graphs to include

From the dashboard, I recommend these graphs:

1. **Mean rating by label.** This shows the main result and the +1.16 difference.
2. **Each person's difference.** Shows that 57 people favored "Person" and 15 favored "AI".
3. **Boxplot of each person's difference.** Checks the Normal condition.
4. **Simulation.** Gives a p-value that doesn't depend on the t-test.
5. **The difference in Group A and in Group B.**
6. **How good each piece is, ignoring the label.** Explains why the two groups differed.
7. **Mean rating by label, for each type.**
8. **Rating by position.** Shows people warming up.

Optional graphs:

- How many people rated "Person" higher (sign test)
- Does the result hold steady as more people answer?
- Did the first piece's label change how they rated the rest?

## Appendix B: The 8 pieces

**Little brother (joke):** My little brother calls himself a chef because he's never burned cereal. Technically, he's undefeated.

**Houseplant (joke):** I told my houseplant I'd water it tomorrow. It didn't make it, but it died believing in me.

**Lighthouse (short story):** Every night, the old lighthouse keeper left the light on, even after the ships stopped coming. The town called him stubborn. Then, one foggy October night, a lost fishing boat followed the beam home. The next morning, there was a basket of fresh fish on his doorstep, and no note.

**Oak tree (short story):** Grandpa always told Maya the oak in the backyard was older than the house. When a storm knocked it down last spring, she counted the rings on the stump. Forty-one. Grandpa had moved in forty-one years ago. That afternoon, the two of them planted an acorn by the porch.

**Rain (poem):**
The morning rain taps on the glass,
a patient drum as minutes pass.
My coffee cools. I let it sit.
I'm in no hurry. Neither is it.

**Dog (poem):**
My dog sits waiting by the door,
the way he's sat each day before.
He doesn't own a single clock,
yet knows my footsteps down the block.

**Umbrella (product review):** ★★★★☆ Umbrella. Works great, keeps me dry, folds up small. Only lost a star because it has never once been with me when it actually rained. That's probably my fault, but I'm blaming the umbrella.

**Alarm clock (product review):** ★★★★☆ Alarm clock. Loud, reliable, impossible to ignore. Exactly what I paid for. Still taking off a star, because every single morning it ruins my day a little, and somebody has to hold it accountable.
