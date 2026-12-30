# Scoring rubric

100 points. The script measures 60 and Claude judges 40. The exact values are in `skills/roasted/rubric.json`.

| Area | Points | Who decides |
|---|---|---|
| Design | 20 | Claude, 5 fixed questions |
| Writing | 20 | Claude, 5 fixed questions |
| Mobile layout | 20 | Script |
| Speed | 15 | Script (Lighthouse) |
| Accessibility | 15 | Script (axe) |
| Basic SEO | 10 | Script |

These weights are our choice, not an industry standard. Say so in the README.

## Judged areas

Claude answers each question `yes` (full points), `partly` (half) or `no` (zero). It must point to something visible as evidence. If it cannot point to a problem, the answer is `yes`. Each question also has a `yesWhen` rule in `rubric.json`, so that two reviews of the same page agree.

### Design (20)

| Id | Question | Points |
|---|---|---|
| D1 | Is there one clear thing to look at first on the first screen? | 4 |
| D2 | Are spacing and alignment consistent? | 4 |
| D3 | Is text easy to read over its background and at its size? | 4 |
| D4 | Do colours, fonts and buttons follow one style? | 4 |
| D5 | Does it look made for this business, with no stock filler or broken parts? | 4 |

### Writing (20)

| Id | Question | Points |
|---|---|---|
| W1 | Does the first screen say what this is and who it is for? | 5 |
| W2 | Is there one clear next step? | 5 |
| W3 | Are claims specific and backed up? | 4 |
| W4 | Is it easy to skim? | 3 |
| W5 | Is it free of typos, placeholder text and old dates? | 3 |

Judge taste fairly. An unusual style is not a problem by itself. It loses points only if it makes the page harder to use.

## Measured areas

### Mobile layout (20), at 375 x 812

| Id | Check | Points |
|---|---|---|
| M1 | Has a viewport tag with `width=device-width` | 4 |
| M2 | No sideways scrolling | 6 |
| M3 | Tap targets pass axe's `target-size` rule. 0 fails: 6. 1 to 3 fails: 3. More: 0 | 6 |
| M4 | Visible text under 12px. None: 4. Up to 10% of characters: 2. More: 0 | 4 |

Use the axe rule for M3. Do not measure element heights yourself. The rule skips links inside sentences and small targets with enough space around them, and a simple height check gets those wrong. This rule may be off by default, so turn it on.

### Speed (15)

Run Lighthouse in its default mobile mode 3 times. Take the middle performance score, then multiply by 0.15 and round to one decimal.

Report these numbers as evidence: Largest Contentful Paint (good is 2.5 seconds or less), Cumulative Layout Shift (good is 0.1 or less) and Total Blocking Time. Always call it a lab test, because real visitors will get different numbers.

### Accessibility (15)

Run axe with the WCAG A and AA tags. Leave out `target-size`, because M3 already counts it. Start at 15 and take off points once per failed rule, not once per element:

| Impact | Points off |
|---|---|
| Critical | 5 |
| Serious | 3 |
| Moderate | 1 |
| Minor | 1 |

The lowest is 0. List axe's "incomplete" results as not checked. This often happens with text contrast over images and animations. Automatic tools find only some problems, so never write "this site is accessible".

### Basic SEO (10)

| Id | Check | Points |
|---|---|---|
| S1 | Search engines may index the page (no `noindex`, not blocked in robots.txt) | 3 |
| S2 | Has a title of 10 to 60 characters. Other length: 1 | 2 |
| S3 | Has a meta description | 2 |
| S4 | Has an H1 | 1 |
| S5 | Has a canonical link | 1 |
| S6 | Has a share image (`og:image`) | 1 |

Missing any of S1 to S6 does not prove the site ranks badly. Do not claim that it does.

## When something was not checked

Leave its points out of both sides:

```
score = round(100 x points earned / points checked)
```

- Always show what was left out, such as "Scored on 85 of 100 points. Speed was not checked."
- If fewer than 60 points were checked, do not give a score. Show the fixes only.

## Order of the fixes

1. Most points lost first.
2. If two are equal, the easier fix first (`small`, `medium`, `large`).
3. Then by id, so the order is always the same.

Show the top 5 in the report. Keep the rest in `score.json`, and say how many more there are.

## What the score means

The burn level turns the score around, from 0 to 10. Higher is worse.

```
burn level = (100 - score) / 10, rounded to the nearest whole number
```

Halves round up, so a score of 65 is 3.5 and becomes 4. `score.ts` works it out. Claude never does.

| Burn level | Score | Roast mode | Polite mode |
|---|---|---|---|
| 0 to 3 | 66 to 100 | mild | Good |
| 4 to 7 | 26 to 65 | medium | Needs work |
| 8 to 10 | 0 to 25 | burnt | Needs major work |

If there is no score, there is no burn level and no label.
