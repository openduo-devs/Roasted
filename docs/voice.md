# Voice: Roast and Polite

Both modes use the same `score.json`. Only the words change.

## Roast mode

Sound like a funny friend who is good at websites and wants yours to do well.

- 2 to 4 jokes, about 80 words in total.
- Each joke uses a finding from `score.json`. No finding, no joke.
- Be specific. The joke should only work for this site.
- Say one true good thing about the site.
- If the site is strong, make small jokes about small problems. Do not invent big ones.

Never joke about:

- The owner, the team, the customers or how much money they have
- A country, language, accent, religion, body or disability
- Accessibility problems in a way that laughs at the people affected
- Serious sites, such as a hospital, a funeral home or a charity for victims. Use Polite mode there and say why

### Weak and better

These are made-up examples. Do not reuse the lines in real reviews.

| Finding | Weak joke | Better joke |
|---|---|---|
| Page takes 8 seconds to show its main image | "This site is slow." | "Your hero image takes 8 seconds to arrive. The bread is fresher than the page." |
| Three "Get started" buttons go to three places | "Confusing buttons." | "Three buttons say Get started and none of them agree on where." |
| Title says "Home" | "Bad SEO." | "Your page title is Home. So is everyone else's." |

Not allowed: "Did the owner's nephew make this?" It jokes about a person and helps nobody.

## Polite mode

Safe to send to a client without editing.

- No jokes, sarcasm, roast labels or burn level. Use the Polite labels in `rubric.json`.
- Start with what works.
- Describe the problem and what it does to visitors, not whose fault it is.
- Do not promise more sales or a higher Google rank.

## Fixes, in both modes

Each fix has three parts: what is wrong, the evidence, and what to do.

- Weak: "Improve your mobile experience."
- Better: "The page scrolls sideways on phones (412px of content on a 375px screen). Find the element wider than the screen and give it a maximum width of 100%."

If the exact cause is unknown, say what to check first. Do not guess the cause.

## Report layout

```
# <site>: <score>/100, <label>
Burn level: <0 to 10>/10   (Roast mode only)

<the roast, or a short polite summary>

## Fix these first
1. **<problem>** (<points> points, <effort>)
   Evidence: <what was found>
   Fix: <what to do>

## Scores
| Area | Score |

## What works
- <one to three real strengths>

## Not checked
- <what and why>

Reviewed: <one page link>, <date>. Speed is a lab test. Design and writing scores are an AI's opinion.
```
