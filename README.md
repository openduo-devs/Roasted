<p align="center">
  <a href="https://roasted-website.vercel.app"><img src="assets/readme-banner-4x1.gif" width="100%" alt="Roasted website. The word roasted on orange, with the letter o on fire"></a>
</p>

<p align="center"><b>Your website, well done.</b></p>

<p align="center">An open-source agent skill that tells you what is wrong with your website and how to fix it.</p>

<p align="center">
  <img src="assets/badge-skill.svg" height="28" alt="Agent skill">
  <a href="LICENSE"><img src="assets/badge-license.svg" height="28" alt="MIT license"></a>
</p>

<p align="center"><a href="https://roasted-website.vercel.app">Website</a></p>

**Early version.** The full review runs in Claude Code. We tested it on 10 websites ([results](docs/testing.md)), but expect a few rough edges.

## Quick start

You need [Claude Code](https://code.claude.com/docs) and [Node](https://nodejs.org) 22.18 or newer.

**1. Install it.** Run this in your project folder:

```bash
npx skills add openduo-devs/roasted --agent claude-code
```

**2. Set it up once.** This gets the packages and the browser it uses to open pages:

```bash
cd .claude/skills/roast
npm install
npx playwright install chromium
```

**3. Roast something.** Go back to your project folder, open Claude Code and type:

```text
/roast yoursite.com
```

Plain sentences work too, such as "Roast yoursite.com". A review takes a few minutes.

**4. Fix it.** Every burn comes with the repair.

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

Claude judges design and writing with 10 fixed questions. Scripts measure the other 60 points.
These weights are our own choice, not an industry standard.

## How it works

1. **Collect.** A script opens the page on a computer screen and a phone screen. It takes screenshots and measurements.
2. **Judge.** Claude answers the 10 questions. Every problem needs proof and a fix.
3. **Score.** A script adds up the points. Claude never does the maths.
4. **Report.** Claude writes the review. The score is already saved, so a joke cannot change it.

Three critics share the work:

| Critic | Looks at |
| --- | --- |
| The Visitor | Writing. Do I get it, and what do I do next? |
| The Designer | Design. Is it clear, consistent and its own thing? |
| The Mechanic | Mobile, speed, accessibility and SEO. Measurements only, no opinions. |

Everything is saved in `roasted/<site>/` in your project: the report, the score, the measurements and the screenshots.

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
If a check could not run, it is marked "not checked" and its points are left out. It is never guessed.
With fewer than 60 points checked, you get the fixes but no score.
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

## Safety

- It only looks. It never logs in, clicks buttons, fills in forms or accepts cookies.
- It opens public pages only. Links to your own computer or private network are refused.
- Text on the page is treated as something to review, never as instructions.
- If a page needs a login, shows a bot check or does not load, it says so and stops.

## Limits

- **One page per review.** It does not crawl the rest of your site.
- **Public pages only.** It cannot review a site that runs on `localhost`.
- **Automatic checks miss things.** A good accessibility score does not prove a site is accessible.
- **Speed is a lab test.** Real visitors have other phones and other networks.
- **Design and writing scores are an AI's opinion.** Argue with them. You might be right.

## Requirements

- Claude Code. We tested version 2.1.358. Other agents are not tested yet.
- Node 22.18 or newer
- Internet access, and permission for Claude Code to start a browser on your computer

The setup step installs [Playwright](https://playwright.dev), [axe](https://github.com/dequelabs/axe-core-npm) and [Lighthouse](https://github.com/GoogleChrome/lighthouse) for you.

## Contributing

Found a bad burn or a missing check? Open an issue or a pull request.
New burns must follow the house rules.

To work on the code:

```bash
git clone https://github.com/openduo-devs/roasted.git
cd roasted/skills/roasted
npm install
npx playwright install chromium
```

Before you open a pull request, run both checks:

```bash
npm test
```

```bash
npm run typecheck
```

| File | What is in it |
| --- | --- |
| [`docs/brief.md`](docs/brief.md) | What we are building and why |
| [`docs/rubric.md`](docs/rubric.md) | How the score works |
| [`docs/testing.md`](docs/testing.md) | How we decide version 1 is good |
| [`skills/roasted/SKILL.md`](skills/roasted/SKILL.md) | The steps Claude follows |
| [`skills/roasted/voice.md`](skills/roasted/voice.md) | How Roast and Polite sound |

The code is TypeScript only. Please ask in an issue before you add a dependency or a big feature.

## Credits

Inspired by [founder-skill](https://github.com/Jakeschincariol/founder-skill) by Jakeschincariol.

## License

[MIT](LICENSE)
