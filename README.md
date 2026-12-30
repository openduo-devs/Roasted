<p align="center">
  <a href="https://roasted-website.vercel.app"><img src="assets/readme-banner-4x1.gif" width="100%" alt="Roasted website. The word roasted on orange, with the letter o on fire"></a>
</p>

<p align="center"><b>Your website, well done.</b></p>

<p align="center">An open-source agent skill that tells you what is wrong with your website and how to fix it.</p>

<p align="center">
  <img src="assets/badge-skill.svg" height="28" alt="Agent skill">
  <a href="LICENSE"><img src="assets/badge-license.svg" height="28" alt="MIT license"></a>
</p>

**Work in progress.** The review does not run yet.

## Quick start

**1. Install it.** Pick your agent.

| Agent | Install |
| --- | --- |
| TODO: first tested agent | TODO: tested install command |

**2. Roast something.**

```text
/roast yoursite.com
```

**3. Fix it.** Every burn comes with the repair.

## Example roast

Sample output. The site is made up.

> **Score: 38/100**
>
> **Burn level: 6/10, medium**
>
> **Burn 1, the headline:** "Reimagining tomorrow, together." Lovely. What do you sell?
>
> **Fix:** Say what the product is and who it is for.
>
> **Burn 2, the buttons:** Five buttons, all shouting. Nobody knows which one to press.
>
> **Fix:** Pick one main action. Make the rest quieter.

## What it checks

Six areas, 100 points.

| Area | What we look at | Points |
| --- | --- | --- |
| Design | Clear focus, spacing, readable text, one style | 20 |
| Writing | What it is, who it is for, a clear next step | 20 |
| Mobile layout | Sideways scrolling, tap targets, tiny text | 20 |
| Speed | Lighthouse mobile score, middle of 3 runs | 15 |
| Accessibility | Rules that fail in axe | 15 |
| Basic SEO | Title, description, H1, can search engines list it | 10 |

Claude judges design and writing. Scripts measure the other 60 points.
These weights are our own choice, not an industry standard.

## Roast or Polite

Same finding. Same fix. Different bedside manner.

**Roast**, the default:

```text
/roast yoursite.com
```

> Your contact form has 14 fields. It is a tax return with a send button.

**Polite**, for clients and bosses:

```text
/roast yoursite.com --polite
```

> Your contact form has 14 fields. A shorter form is easier to finish.

**The fix, both ways:** Ask only for what you need to reply.

## How the score works

Six areas add up to a score out of 100. Higher is better.
The burn level flips it: `(100 - score) / 10`, rounded to the nearest whole number. Halves round up.
So a score of 38 is a burn level of 6.
The full rules are in the [rubric](docs/rubric.md).

| Burn level | Verdict |
| --- | --- |
| 0 to 3 | mild |
| 4 to 7 | medium |
| 8 to 10 | burnt |

## House rules

1. Roast the page, never the person.
2. Every burn names a real problem.
3. No burn without a fix.

Only roast sites you own or have permission to share feedback on.

## Limits

- **One page per review.** It does not crawl the rest of your site.
- **Speed is a lab test.** Real visitors have other phones and other networks.
- **Design and writing scores are an AI's opinion.** Argue with them. You might be right.

## Requirements

- TODO: supported agent and version
- TODO: any other tools it needs

## Contributing

Found a bad burn or a missing check? Open an issue or a pull request.
New burns must follow the house rules.

## Credits

Inspired by [founder-skill](https://github.com/Jakeschincariol/founder-skill) by Jakeschincariol.

## License

[MIT](LICENSE)
