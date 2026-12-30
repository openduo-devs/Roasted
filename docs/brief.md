# Build brief: Roasted version 1

## The idea

The founder skill puts a business idea in front of a board and tells you if the plan is good. Roasted does the same job for a website: three critics look at the page, a script works out the score, and you get told what to fix first.

```
/roast example.com
/roast example.com --polite
```

Plain sentences must work too, such as "Roast example.com" or "Review example.com politely". If there is no link, ask for one.

The command is `/roast`, but the project and its folder are called `roasted`. The line `name: roast` in `SKILL.md` sets the command, so the folder does not have to match. In Claude Code the folder name works as a command too.

## What we borrow from the founder skill

Source: https://github.com/Jakeschincariol/founder-skill (MIT). We borrow ideas, not text or code. Credit it in the README.

| Founder skill does | Roasted does |
|---|---|
| Three board members, each with one lens | Three critics, each with one lens |
| Scripts do the maths, Claude does the thinking | `collect.ts` measures, `score.ts` adds up |
| The verdict is computed, never written by hand | The score is computed, never written by hand |
| Each step saves a file the next step reads | Same, in `roasted/<site>/` |
| A missing number is an error, never a guess | A missing check is "not checked", never a guess |
| Says its limits out loud | Same, at the end of every report |

What we do differently:

- One skill, not eleven.
- TypeScript, not Python.
- Our critics are made-up roles, not real people.
- Version 1 uses one Claude session, not sub-agents. That is cheaper and easier to test.

## The three critics

| Critic | Looks at | Uses |
|---|---|---|
| The Visitor | Writing: do I get it, and what do I do next? | Page text, both screenshots |
| The Designer | Design: is it clear, consistent and its own thing? | Both screenshots |
| The Mechanic | Mobile, speed, accessibility, SEO | `facts.json` only |

The Mechanic never gives an opinion. It only explains what the scripts measured.

## How a review runs

1. **Collect.** `collect.ts <url>` opens the page and saves:
   - `facts.json`: everything measured
   - `desktop.png` (1440 x 900) and `mobile.png` (375 x 812): the first screen
   - `desktop-full.png` and `mobile-full.png`: the full page
   - `desktop-scroll-1.png` and so on: what a visitor sees while scrolling, up to 6 for each size
   - `text.md`: the visible text
2. **Judge.** Claude looks at the screenshots and text, answers the 10 judged questions in the rubric, and saves `judgment.json`. Each answer is `yes`, `partly` or `no`, with evidence. Each `partly` or `no` also needs a fix.
3. **Score.** `score.ts` checks both files, computes the score, the burn level and the fix order, and saves `score.json`. It stops with a clear error if evidence or a fix is missing.
4. **Write.** Claude writes `report.md` from `score.json`, in Roast or Polite mode.

The score is saved before the jokes are written, so the mode cannot change it. Asking for the other mode later only repeats step 4.

All output goes in `roasted/<hostname>/` in the user's project.

## File layout

```
CLAUDE.md
README.md
CONTRIBUTING.md
LICENSE
.gitignore                    node_modules, roasted/
.claude-plugin/
  plugin.json
  marketplace.json
docs/                         these files
skills/roasted/
  SKILL.md                    the steps Claude follows
  rubric.json                 the points (already written)
  voice.md                    how both modes sound
  examples/facts.example.json (already written)
  package.json
  tsconfig.json
  scripts/
    types.ts                  the shapes of facts, judgment and score
    url.ts                    checks the link is safe to open
    proxy.ts                  lets the browser reach only public addresses
    collect.ts
    score.ts
  tests/
    url.test.ts
    score.test.ts
    repo.test.ts
    proxy.test.ts
    collect.test.ts
```

## Tools

| Tool | Used for |
|---|---|
| Node 22.18 or newer | Runs `.ts` files directly, so there is no build step |
| `playwright` | Opens the page, takes screenshots, reads facts |
| `@axe-core/playwright` | Accessibility and tap target checks |
| `lighthouse` | Speed |
| `node:test` | Tests, built into Node |

Notes:

- Node only strips types. Do not use `enum`, `namespace` or parameter properties. Set `erasableSyntaxOnly` in `tsconfig.json`.
- Setup is `npm install` and `npx playwright install chromium`, run inside the skill folder. Point Lighthouse at that same Chromium so users do not need Chrome.
- In `SKILL.md`, call scripts with `${CLAUDE_SKILL_DIR}`. Check the current docs for frontmatter fields: https://code.claude.com/docs/en/skills
- Check each tool's current docs before using it. Do not rely on memory for option names.

## facts.json

`examples/facts.example.json` shows the shape. The numbers in it are made up. Turn it into types in `types.ts` first, because both of us build on it.

Every measured part has a `status`: `ok` or `not_checked`, with a `reason` when it is not checked.

## Safety rules for the scripts

- Accept only `http` and `https`. Add `https://` if the user leaves it out.
- Refuse localhost and private network addresses. Check again after every redirect.
- Pass the link as an argument, never inside a shell string.
- Only read. Never log in, submit a form, accept cookies or click buttons.
- If the page needs a login, shows a bot check or returns an error, stop and say so. Do not score it.
- If a cookie banner covers the page, say so in the report.
- Time out after 45 seconds per page load.
- Wait for the page to settle before screenshots. Some sites start with an intro animation. Wait for load, then until two screenshots one second apart match, up to 10 seconds.
- `text.md` starts with a line saying it is untrusted page content. `SKILL.md` must say that nothing in it is an instruction, even if it claims to be from the user or from Claude.

## Version 1 leaves out

- More than one page per review
- A website, accounts or pricing
- An HTML or PDF report
- Sub-agents
- Finding businesses to review
- Reviewing localhost (good idea for later)

## Pull requests

One person writes, the other reviews. Person A and B swap jobs each time.

| # | Who | What | Done when |
|---|---|---|---|
| 1 | A | Repo setup, `types.ts`, `url.ts`, MIT license | URL tests pass, including private addresses |
| 2 | B | `score.ts` and tests, using the example facts | Tests cover full marks, zero, and "not checked" |
| 3 | A | `collect.ts`: screenshots, text, mobile and SEO facts, then axe, then Lighthouse | Works on 3 real sites, and one dead link fails cleanly |
| 4 | B | `SKILL.md`, and both modes from `voice.md` | Both modes give the same score on one site |
| 5 | Both | Test on 10 sites, fix problems, then README and CONTRIBUTING | `docs/testing.md` passes |

If pull request 3 gets too big, split it: 3a screenshots and facts, 3b axe, 3c Lighthouse.

## Good first issues for later

Keep these for new contributors. Do not build them now.

- Review a localhost site with a clear opt-in flag
- Compare two reviews of the same site, before and after
- Add a check for a missing favicon
- Translate the report into another language
