# Contributing to Roasted

Thanks for helping. Roasted is made by two student developers, and small fixes are as welcome as big ones.

## Report a problem

Open an issue. These details help us most:

- The command you typed and the page you reviewed
- What you expected, and what you got
- For a wrong claim: the line from `report.md`, and what is really on the page
- For an error: the full message, your operating system and the output of `node --version`

Leave out private pages, passwords and client details. Do not post a roast of someone else's small business.

## Set it up

You need [Node](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/openduo-devs/roasted.git
cd roasted/skills/roasted
npm install
npx playwright install chromium
```

There is no build step. Node runs the `.ts` files directly.

## Try your change

This collects the facts from a page, without Claude:

```bash
node scripts/collect.ts example.com
```

To try the whole skill, install your copy in another project folder. Use your own path:

```bash
npx skills add /path/to/roasted --agent claude-code
```

## Before you open a pull request

Run both checks in `skills/roasted`:

```bash
npm test
```

```bash
npm run typecheck
```

Then check that your pull request follows these rules:

- It does one thing.
- If you fixed a bug, a test fails without your fix.
- The code is TypeScript. No plain JavaScript and no HTML files.
- There are no em dashes in any file. A test checks this.
- There are no API keys, passwords or client data.

Please open an issue first if you want to add a dependency, a feature or a new check, or change the points.

## Rules for burns

- Roast the page, never the person.
- Every joke points to a real finding, with proof and a fix.
- Roast and Polite keep the same score and the same fixes.
- If something was not checked, say so. Never guess.

[`voice.md`](skills/roasted/voice.md) has examples of weak and better jokes.

## Good first issues

- Review a `localhost` site, with a clear option to allow it
- Compare two reviews of the same site, before and after
- Add a check for a missing favicon
- Translate the report into another language

## Where things are

| File | What is in it |
| --- | --- |
| [`docs/brief.md`](docs/brief.md) | What we are building and why |
| [`docs/rubric.md`](docs/rubric.md) | How the score works |
| [`docs/testing.md`](docs/testing.md) | How we decide version 1 is good |
| [`skills/roasted/SKILL.md`](skills/roasted/SKILL.md) | The steps Claude follows |
| [`skills/roasted/rubric.json`](skills/roasted/rubric.json) | The points |
| [`skills/roasted/scripts/`](skills/roasted/scripts) | The code that measures and scores |
