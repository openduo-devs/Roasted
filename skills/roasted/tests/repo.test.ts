import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Rubric } from "../scripts/types.ts";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const rubric: Rubric = JSON.parse(readFileSync(new URL("../rubric.json", import.meta.url), "utf8"));
const items = rubric.areas.flatMap((area) => area.items);

test("rubric.json adds up to 100, and each area adds up to its points", () => {
  const sum = (list: { points: number }[]) => list.reduce((total, { points }) => total + points, 0);
  assert.equal(rubric.total, 100);
  assert.equal(sum(rubric.areas), rubric.total);
  for (const area of rubric.areas) assert.equal(sum(area.items), area.points, area.id);
  assert.equal(new Set(items.map(({ id }) => id)).size, items.length, "ids are unique");
});

test("every measured item has a problem, a fix and an effort", () => {
  for (const item of items.filter(({ check }) => check)) {
    assert.ok(item.problem && item.fix, item.id);
    assert.ok(rubric.effortOrder.includes(item.effort!), item.id);
    for (const [rule, { fix, effort }] of Object.entries(item.ruleFixes ?? {})) {
      assert.ok(fix && rubric.effortOrder.includes(effort), rule);
    }
  }
});

test("SKILL.md makes the command /roast, has a description, stays short, and every file it mentions exists", () => {
  const skill = readFileSync(new URL("../SKILL.md", import.meta.url), "utf8");
  assert.match(skill, /^---\nname: roast\ndescription: \S.{50,1500}\n/);
  assert.ok(skill.split("\n").length < 200);
  const mentioned = [...skill.matchAll(/\$\{CLAUDE_SKILL_DIR\}\/([\w./-]*\w)/g)].map((match) => match[1]!);
  assert.ok(mentioned.includes("scripts/collect.ts") && mentioned.includes("voice.md"));
  for (const file of mentioned) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
});

test("no em dashes in any text file", () => {
  // "roasted/" at the top holds review output. "skills/roasted/" is our code.
  const skip = /(^|\/)(node_modules|\.git|\.claude)\/|^roasted\//;
  const files = (readdirSync(repo, { recursive: true }) as string[]).filter(
    (file) => /\.(md|ts|json|css|yml|svg)$/.test(file) && !skip.test(file),
  );
  assert.ok(files.includes("skills/roasted/scripts/score.ts"), "the search must reach our code");
  const bad = files.filter((file) => readFileSync(`${repo}/${file}`, "utf8").includes("\u2014"));
  assert.deepEqual(bad, []);
});

test("rubric.json says what earns a yes for every judged question", () => {
  const judged = rubric.areas.flatMap((area) => area.items).filter((item) => item.question);
  assert.equal(judged.length, 10);
  for (const item of judged) assert.ok(item.yesWhen, item.id);
});
