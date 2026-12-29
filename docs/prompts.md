# Prompts for Claude Code

Open Claude Code in the `Roasted` folder. Use one prompt at a time, and check the result before you paste the next one.

## 0. Plan

```
Read CLAUDE.md and every file it lists. Do not write code yet.

Tell us in simple English:
1. What you will build, in 5 sentences
2. Anything in the docs that is unclear, wrong or contradictory
3. Any tool option you need to check in the current docs
4. Your plan for pull request 1 only
```

## 1. Setup and safe links

```
Build pull request 1 from docs/brief.md: repo setup, types.ts, url.ts, the MIT license and their tests.
Base types.ts on examples/facts.example.json and rubric.json.
Work on a new git branch. Run the tests and show the real output. Explain each file, then stop.
```

## 2. The score

```
Build pull request 2 from docs/brief.md: score.ts and its tests.
Read all points from rubric.json. Do not copy them into the code.
Cover every score.test.ts and repo.test.ts case in docs/testing.md that can run now.
Work on a new git branch. Show the real test output. Explain how the score is worked out, then stop.
```

## 3. Collecting facts

```
Build pull request 3 from docs/brief.md: collect.ts.
Follow every rule in "Safety rules for the scripts". If it gets big, split it as 3a, 3b and 3c and stop after each.
Test it on https://lenis.dev/ and 2 sites we give you, plus one dead link.
Show us the facts.json files and tell us where the screenshots are. Do not fill in anything that was not measured. Then stop.
```

## 4. The skill

```
Build pull request 4 from docs/brief.md: SKILL.md, using docs/voice.md for both modes. Move voice.md into the skill folder and update every link to it.
Keep SKILL.md under 200 lines. It should tell Claude the steps and point to rubric.json and voice.md, not repeat them.
Check the current frontmatter rules at https://code.claude.com/docs/en/skills
Tell us how to install it locally and try it. Then stop.
```

## 5. README and contributing

Run this only after the 10-site test in `docs/testing.md` passes.

```
Build the last part of pull request 5: README.md, CONTRIBUTING.md and the two plugin files.
Order for the README: what it is in one line, a real example from our own site, install, use, what it checks, how the score works, honest limits, contributing, license.
Credit https://github.com/Jakeschincariol/founder-skill as inspiration.
Markdown only. Describe only what works. No made-up screenshots or numbers. Then stop.
```

## When something breaks

```
This went wrong: <paste the exact error or the wrong claim>
Find the cause before you change anything. Tell us the cause in simple words, add a test that fails because of it, then fix it and show the test passing.
```
