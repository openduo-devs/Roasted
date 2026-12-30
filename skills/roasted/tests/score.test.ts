import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ReviewError, scoreReview } from "../scripts/score.ts";
import type {
  AccessibilityFacts,
  Answer,
  Facts,
  JudgedAnswer,
  Judgment,
  MobileFacts,
  Rubric,
  SeoFacts,
  SpeedFacts,
} from "../scripts/types.ts";

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const rubric: Rubric = read("../rubric.json");
const example = (): Facts => read("../examples/facts.example.json");

type AllMeasured = Facts & {
  mobile: MobileFacts;
  speed: SpeedFacts;
  accessibility: AccessibilityFacts;
  seo: SeoFacts;
};

function perfectFacts(): AllMeasured {
  const facts = example() as AllMeasured;
  facts.mobile = { ...facts.mobile, contentWidth: 375, tapTargetFailures: [], smallTextPercent: 0 };
  facts.speed = {
    status: "ok",
    runs: [100, 100, 100],
    medianScore: 100,
    largestContentfulPaintMs: 900,
    cumulativeLayoutShift: 0,
    totalBlockingTimeMs: 0,
  };
  facts.accessibility = { status: "ok", failedRules: [], notChecked: [] };
  facts.seo = { ...facts.seo, metaDescription: "Fresh bread in Pune.", shareImage: "https://example.com/share.png" };
  return facts;
}

const JUDGED = ["D1", "D2", "D3", "D4", "D5", "W1", "W2", "W3", "W4", "W5"];

function judged(answer: Answer): Judgment {
  return {
    answers: JUDGED.map((id): JudgedAnswer =>
      answer === "yes"
        ? { id, answer, evidence: "Seen on the page." }
        : { id, answer, problem: "A problem.", evidence: "Seen on the page.", fix: "A fix.", effort: "small" },
    ),
  };
}

const taps = (count: number) => Array.from({ length: count }, (_, n) => ({ selector: `a.link-${n}`, text: "Link" }));
const lost = (facts: Facts, id: string) =>
  scoreReview(facts, judged("yes"), rubric).findings.find((finding) => finding.id === id)?.pointsLost ?? 0;

test("a perfect page scores 100 with nothing to fix", () => {
  const score = scoreReview(perfectFacts(), judged("yes"), rubric);
  assert.equal(score.score, 100);
  assert.equal(score.pointsChecked, 100);
  assert.deepEqual(score.findings, []);
  assert.deepEqual(score.notChecked, []);
  assert.equal(score.burnLevel, 0);
  assert.equal(score.labels?.roast, "mild");
});

test("an awful page scores 0", () => {
  const facts = perfectFacts();
  facts.mobile = { ...facts.mobile, viewportTag: null, contentWidth: 900, tapTargetFailures: taps(9), smallTextPercent: 50 };
  facts.speed = { ...facts.speed, runs: [0, 0, 0], medianScore: 0 };
  facts.accessibility.failedRules = ["image-alt", "label", "link-name", "button-name"].map((id) => ({
    id,
    impact: "critical",
    help: "Help text",
    count: 1,
    examples: ["a"],
  }));
  facts.seo = {
    status: "ok",
    indexable: false,
    blockedBy: "noindex",
    title: null,
    metaDescription: null,
    h1: [],
    canonical: null,
    shareImage: null,
  };
  const score = scoreReview(facts, judged("no"), rubric);
  assert.equal(score.score, 0);
  assert.equal(score.burnLevel, 10);
  assert.equal(score.labels?.polite, "Needs major work");
  // The points on the findings always explain the whole score.
  assert.equal(Math.round(score.findings.reduce((sum, finding) => sum + finding.pointsLost, 0)), 100);
});

test("the example facts give the score we worked out by hand", () => {
  // Mobile 4+0+3+2 = 9, speed 61 * 0.15 = 9.2, accessibility 15-5 = 10, SEO 3+2+0+1+1+0 = 7, judged 20.
  const score = scoreReview(example(), judged("partly"), rubric);
  assert.deepEqual(
    score.areas.map((area) => [area.id, area.pointsEarned]),
    [["design", 10], ["writing", 10], ["mobile", 9], ["speed", 9.2], ["accessibility", 10], ["seo", 7]],
  );
  assert.equal(score.pointsEarned, 55.2);
  assert.equal(score.score, 55);
  assert.deepEqual(score.warnings, ["A cookie banner covers part of the first screen."]);
  assert.match(score.findings.find((finding) => finding.id === "M2")!.evidence, /412px wide on a 375px screen/);
});

test("each band edge gives the right points", () => {
  for (const [count, points] of [[0, 0], [1, 3], [3, 3], [4, 6]] as const) {
    const facts = perfectFacts();
    facts.mobile.tapTargetFailures = taps(count);
    assert.equal(lost(facts, "M3"), points, `${count} tap targets`);
  }
  for (const [percent, points] of [[0, 0], [0.1, 2], [10, 2], [10.1, 4]] as const) {
    const facts = perfectFacts();
    facts.mobile.smallTextPercent = percent;
    assert.equal(lost(facts, "M4"), points, `${percent}% small text`);
  }
  for (const [length, points] of [[0, 2], [9, 1], [10, 0], [60, 0], [61, 1]] as const) {
    const facts = perfectFacts();
    facts.seo.title = "a".repeat(length);
    assert.equal(lost(facts, "S2"), points, `title of ${length} characters`);
  }
});

test("the burn level and label change exactly where the rubric says", () => {
  const no = judged("no").answers;
  const yes = judged("yes").answers;
  const only = (...ids: string[]): Judgment => ({
    answers: yes.map((answer, n) => (ids.includes(answer.id) ? answer : no[n]!)),
  });
  const badMobile = (speed: number) => {
    const facts = perfectFacts();
    facts.mobile = { ...facts.mobile, viewportTag: null, contentWidth: 900, tapTargetFailures: taps(9), smallTextPercent: 50 };
    facts.speed.medianScore = speed;
    return facts;
  };
  for (const [facts, judgment, number, burnLevel, roast, polite] of [
    [perfectFacts(), only("W4", "W5"), 66, 3, "mild", "Good"],
    [perfectFacts(), only("W1"), 65, 4, "medium", "Needs work"],
    [badMobile(7), only(), 26, 7, "medium", "Needs work"],
    [badMobile(0), only(), 25, 8, "burnt", "Needs major work"],
  ] as const) {
    const score = scoreReview(facts, judgment, rubric);
    assert.equal(score.score, number);
    assert.equal(score.burnLevel, burnLevel, `burn level for ${number}`);
    assert.deepEqual(score.labels, { roast, polite });
  }
});

test("accessibility counts each rule once, skips target-size and stops at 0", () => {
  const rule = (id: string, impact: "critical" | "serious" | "minor", count = 1) =>
    ({ id, impact, help: "Help", count, examples: ["a"] });
  const facts = perfectFacts();
  facts.accessibility.failedRules = [rule("color-contrast", "serious", 40), rule("target-size", "serious")];
  const score = scoreReview(facts, judged("yes"), rubric);
  assert.deepEqual(score.findings.map(({ id, pointsLost }) => [id, pointsLost]), [["A1:color-contrast", 3]]);
  assert.match(score.findings[0]!.fix, /contrast/);

  facts.accessibility.failedRules = ["a", "b", "c", "d"].map((id) => rule(id, "critical"));
  assert.equal(scoreReview(facts, judged("yes"), rubric).score, 85);
});

test("speed fixes match the numbers that are bad", () => {
  const facts = perfectFacts();
  facts.speed = { ...facts.speed, medianScore: 60, largestContentfulPaintMs: 2500, totalBlockingTimeMs: 900 };
  const { fix, evidence } = scoreReview(facts, judged("yes"), rubric).findings[0]!;
  assert.match(fix, /JavaScript/);
  assert.doesNotMatch(fix, /biggest thing/);
  assert.match(evidence, /lab test/);
});

test("speed not checked: scored out of 85, and the result says so", () => {
  const facts: Facts = { ...perfectFacts(), speed: { status: "not_checked", reason: "Lighthouse failed." } };
  const score = scoreReview(facts, judged("partly"), rubric);
  assert.equal(score.pointsChecked, 85);
  assert.equal(score.score, Math.round((100 * 65) / 85));
  assert.deepEqual(score.notChecked, [{ id: "speed", name: "Speed", reason: "Lighthouse failed." }]);
});

test("one check that did not run is left out, and the rest of its area still counts", () => {
  const facts = perfectFacts();
  facts.mobile.tapTargetFailures = null;
  facts.mobile.notChecked = [{ id: "M3", reason: "axe failed." }];
  facts.seo.indexable = null;
  facts.seo.notChecked = [{ id: "S1", reason: "robots.txt did not load." }];
  const score = scoreReview(facts, judged("yes"), rubric);
  assert.equal(score.pointsChecked, 91);
  assert.equal(score.score, 100);
  assert.deepEqual(score.notChecked.map(({ id }) => id), ["M3", "S1"]);
});

test("fewer than 60 points checked: no score and no burn level, but the findings stay", () => {
  const off = { status: "not_checked", reason: "It failed." } as const;
  const facts: Facts = { ...perfectFacts(), mobile: off, speed: off, accessibility: off };
  const score = scoreReview(facts, judged("no"), rubric);
  assert.equal(score.pointsChecked, 50);
  assert.equal(score.score, null);
  assert.equal(score.burnLevel, null);
  assert.equal(score.labels, null);
  assert.equal(score.findings.length, 10);
});

test("a judged answer without evidence, a fix or an effort is an error", () => {
  const bad = (change: object, message: RegExp) => {
    const judgment = judged("partly");
    judgment.answers[2] = { ...judgment.answers[2], ...change } as JudgedAnswer;
    assert.throws(
      () => scoreReview(perfectFacts(), judgment, rubric),
      (error) => error instanceof ReviewError && message.test(error.message),
      String(message),
    );
  };
  bad({ evidence: " " }, /D3 has no evidence/);
  bad({ fix: undefined }, /D3 has no fix/);
  bad({ problem: "" }, /D3 has no problem/);
  bad({ effort: "tiny" }, /D3 needs an effort/);
  bad({ answer: "maybe" }, /D3 must be "yes", "partly" or "no"/);
  bad({ answer: "yes", evidence: "" }, /D3 has no evidence/);
  bad({ id: "D1" }, /D1 needs exactly 1 answer, but has 2[^]*D3 needs exactly 1 answer, but has 0/);
  bad({ id: "Z9" }, /Z9 is not a judged question/);
});

test("a missing fact is an error, never a guess", () => {
  const facts = perfectFacts();
  facts.mobile.smallTextPercent = null;
  facts.speed.medianScore = Number.NaN;
  delete (facts.seo as Partial<SeoFacts>).title;
  assert.throws(
    () => scoreReview(facts, judged("yes"), rubric),
    /mobile\.smallTextPercent[^]*speed\.medianScore[^]*seo\.title/,
  );
});

test("the fix order is by points, then effort, then id, every time", () => {
  const judgment = judged("yes");
  const problem = { problem: "P", evidence: "E", fix: "F" };
  const set = (id: string, answer: "partly" | "no", effort: "small" | "large") => {
    judgment.answers[JUDGED.indexOf(id)] = { id, answer, effort, ...problem };
  };
  set("D1", "no", "large");
  set("D2", "no", "small");
  set("W3", "no", "small");
  set("W1", "no", "large");
  set("W4", "partly", "small");
  const order = (answers: JudgedAnswer[]) =>
    scoreReview(perfectFacts(), { answers }, rubric).findings.map(({ id }) => id);
  assert.deepEqual(order(judgment.answers), ["W1", "D2", "W3", "D1", "W4"]);
  assert.deepEqual(order([...judgment.answers].reverse()), ["W1", "D2", "W3", "D1", "W4"]);
});

test("the command saves score.json, and explains errors without a stack trace", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "roasted-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const script = fileURLToPath(new URL("../scripts/score.ts", import.meta.url));
  const run = () => execFileSync(process.execPath, [script, folder], { encoding: "utf8", stdio: "pipe" });

  writeFileSync(join(folder, "facts.json"), JSON.stringify(example()));
  assert.throws(run, (error: { status: number; stderr: string }) => {
    assert.equal(error.status, 1);
    assert.match(error.stderr, /Could not read judgment\.json/);
    assert.doesNotMatch(error.stderr, /\n\s+at /);
    return true;
  });
  writeFileSync(join(folder, "judgment.json"), JSON.stringify(judged("partly")));
  assert.match(run(), /55\/100, from 100 of 100 points checked/);
  const saved = JSON.parse(readFileSync(join(folder, "score.json"), "utf8"));
  assert.equal(saved.score, 55);
  assert.equal(saved.burnLevel, 5);
});
