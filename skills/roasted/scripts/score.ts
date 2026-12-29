// Works out the score. Run it with the folder that holds facts.json and judgment.json:
//   node score.ts roasted/example.com
// All points come from rubric.json. None are written here.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type {
  AccessibilityFacts,
  Facts,
  Finding,
  Judgment,
  MobileFacts,
  NotScored,
  Rubric,
  RubricArea,
  RubricItem,
  Score,
  SeoFacts,
  SpeedFacts,
} from "./types.ts";

/** Something is wrong in the files. The message says what to correct. */
export class ReviewError extends Error {}

/** What one rubric item earned. `reason` means it was not checked. */
type Result = { earned: number; findings: Finding[] } | { reason: string };

const MEASURED_AREAS = ["mobile", "speed", "accessibility", "seo"] as const;

/** Points can have one decimal. This removes tiny errors such as 0.30000000000000004. */
const tidy = (points: number) => Math.round(points * 10) / 10;

export function scoreReview(facts: Facts, judgment: Judgment, rubric: Rubric): Score {
  const problems = [...checkFacts(facts), ...checkJudgment(judgment, rubric)];
  if (problems.length > 0) throw new ReviewError(problems.join("\n"));

  const findings: Finding[] = [];
  const notChecked: NotScored[] = [];
  const areas = rubric.areas.map((area) => {
    let earned = 0;
    let checked = 0;
    const areaFacts = area.decidedBy === "script" ? facts[area.id as (typeof MEASURED_AREAS)[number]] : null;
    if (areaFacts?.status === "not_checked") {
      notChecked.push({ id: area.id, name: area.name, reason: areaFacts.reason });
    } else {
      for (const item of area.items) {
        const result = area.decidedBy === "claude" ? judge(item, area, judgment, rubric) : measure(item, area, facts);
        if ("reason" in result) {
          notChecked.push({ id: item.id, name: item.check ?? item.id, reason: result.reason });
          continue;
        }
        earned += result.earned;
        checked += item.points;
        findings.push(...result.findings);
      }
    }
    return { id: area.id, name: area.name, pointsEarned: tidy(earned), pointsChecked: checked };
  });

  if (facts.accessibility.status === "ok") {
    for (const check of facts.accessibility.notChecked) {
      notChecked.push({ ...check, name: `Accessibility rule ${check.id}` });
    }
  }

  const effort = (finding: Finding) => rubric.effortOrder.indexOf(finding.effort);
  findings.sort(
    (a, b) => b.pointsLost - a.pointsLost || effort(a) - effort(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );

  const pointsEarned = tidy(areas.reduce((sum, area) => sum + area.pointsEarned, 0));
  const pointsChecked = areas.reduce((sum, area) => sum + area.pointsChecked, 0);
  const enough = pointsChecked >= rubric.minimumCheckedPoints;
  const score = enough ? Math.round((100 * pointsEarned) / pointsChecked) : null;
  // Math.round sends halves up, as docs/rubric.md asks: a score of 65 is 3.5 and becomes 4.
  const burnLevel = score === null ? null : Math.round((100 - score) / 10);
  const label = score === null ? undefined : rubric.labels.find((entry) => score >= entry.min);
  return {
    finalUrl: facts.finalUrl,
    score,
    burnLevel,
    labels: label ? { roast: label.roast, polite: label.polite } : null,
    pointsEarned,
    pointsChecked,
    warnings: facts.warnings,
    areas,
    findings,
    notChecked,
  };
}

function judge(item: RubricItem, area: RubricArea, judgment: Judgment, rubric: Rubric): Result {
  const answer = judgment.answers.find((entry) => entry.id === item.id)!;
  const earned = item.points * rubric.judgedAnswers[answer.answer];
  if (answer.answer === "yes") return { earned, findings: [] };
  const { problem, evidence, fix, effort } = answer;
  const pointsLost = tidy(item.points - earned);
  return { earned, findings: [{ id: item.id, area: area.id, pointsLost, problem, evidence, fix, effort }] };
}

function measure(item: RubricItem, area: RubricArea, facts: Facts): Result {
  /** Full points give no finding. Anything less uses the words from rubric.json. */
  const result = (earned: number, evidence: string, fix = item.fix!): Result => {
    const pointsLost = tidy(item.points - earned);
    const finding = { id: item.id, area: area.id, pointsLost, problem: item.problem!, evidence, fix, effort: item.effort! };
    return { earned, findings: pointsLost > 0 ? [finding] : [] };
  };
  const passOrFail = (pass: boolean, evidence: string) => result(pass ? item.points : 0, evidence);

  // scoreReview only calls this for areas with status "ok".
  const mobile = facts.mobile as MobileFacts;
  const seo = facts.seo as SeoFacts;
  const whyNot = (list: MobileFacts["notChecked"]) => ({ reason: list!.find((check) => check.id === item.id)!.reason });

  switch (item.id) {
    case "M1": {
      const tag = mobile.viewportTag;
      const pass = tag !== null && /(^|[,;\s])width\s*=\s*device-width/i.test(tag);
      return passOrFail(pass, tag === null ? "There is no viewport tag." : `The viewport tag says "${tag}".`);
    }
    case "M2":
      return passOrFail(
        mobile.contentWidth <= mobile.viewportWidth,
        `The content is ${mobile.contentWidth}px wide on a ${mobile.viewportWidth}px screen.`,
      );
    case "M3": {
      const fails = mobile.tapTargetFailures;
      if (fails === null) return whyNot(mobile.notChecked);
      const shown = fails.slice(0, 5).map(({ text, selector }) => (text ? `"${text}"` : selector));
      const count = fails.length === 1 ? "1 element fails" : `${fails.length} elements fail`;
      return result(band(item, fails.length), `${count} the axe target-size rule, such as ${shown.join(", ")}.`);
    }
    case "M4": {
      const percent = mobile.smallTextPercent;
      if (percent === null) return whyNot(mobile.notChecked);
      return result(band(item, percent), `${percent}% of the visible text is smaller than 12px.`);
    }
    case "P1":
      return measureSpeed(item, facts.speed as SpeedFacts, result);
    case "A1":
      return measureAccessibility(item, area, facts.accessibility as AccessibilityFacts);
    case "S1":
      if (seo.indexable === null) return whyNot(seo.notChecked);
      return passOrFail(seo.indexable, `Blocked by ${seo.blockedBy ?? "an unknown rule"}.`);
    case "S2": {
      const title = seo.title?.trim() ?? "";
      if (title === "") return result(0, "There is no title.");
      const length = [...title].length;
      const good = length >= 10 && length <= 60;
      return result(good ? item.points : item.otherLengthPoints!, `The title is "${title}" (${length} characters).`);
    }
    case "S3":
      return passOrFail(Boolean(seo.metaDescription?.trim()), "There is no meta description tag with text in it.");
    case "S4":
      return passOrFail(seo.h1.length > 0, "There is no H1 on the page.");
    case "S5":
      return passOrFail(Boolean(seo.canonical?.trim()), "There is no canonical link tag.");
    case "S6":
      return passOrFail(Boolean(seo.shareImage?.trim()), "There is no og:image tag.");
    default:
      throw new ReviewError(`rubric.json has a measured item that score.ts does not know: ${item.id}`);
  }
}

function measureSpeed(
  item: RubricItem,
  speed: SpeedFacts,
  result: (earned: number, evidence: string, fix?: string) => Result,
): Result {
  const seconds = (speed.largestContentfulPaintMs / 1000).toFixed(1);
  const evidence =
    `Lighthouse lab test, middle of ${speed.runs.length} runs: ${speed.medianScore} out of 100. ` +
    `Largest Contentful Paint ${seconds} seconds (good is 2.5 or less), ` +
    `Cumulative Layout Shift ${speed.cumulativeLayoutShift} (good is 0.1 or less), ` +
    `Total Blocking Time ${speed.totalBlockingTimeMs} ms (good is 200 or less).`;
  const fixes = item.metrics!.filter((metric) => speed[metric.fact] > metric.good).map((metric) => metric.fix);
  // Multiply before dividing: 61 * 0.15 is 9.149999999999999, which would round the wrong way.
  const earned = Math.round((speed.medianScore * item.points) / 10) / 10;
  return result(earned, evidence, fixes.length > 0 ? fixes.join(" ") : item.fix);
}

/** One finding for each failed rule. Together they never lose more than the item's points. */
function measureAccessibility(item: RubricItem, area: RubricArea, facts: AccessibilityFacts): Result {
  const cost = (rule: AccessibilityFacts["failedRules"][number]) => item.deductions![rule.impact];
  const rules = facts.failedRules
    .filter((rule) => !item.excludeRules?.includes(rule.id))
    .sort((a, b) => cost(b) - cost(a) || (a.id < b.id ? -1 : 1));
  let left = item.points;
  const findings = rules.map((rule): Finding => {
    const pointsLost = Math.min(left, cost(rule));
    left -= pointsLost;
    const { fix, effort } = item.ruleFixes?.[rule.id] ?? { fix: item.fix!, effort: item.effort! };
    const count = rule.count === 1 ? "1 element fails" : `${rule.count} elements fail`;
    const evidence = `${count} the axe rule ${rule.id} (${rule.impact}), such as ${rule.examples.join(", ")}.`;
    return { id: `${item.id}:${rule.id}`, area: area.id, pointsLost, problem: `${rule.help}.`, evidence, fix, effort };
  });
  return { earned: left, findings };
}

function band(item: RubricItem, value: number): number {
  return item.bands!.find(({ max }) => max === null || value <= max)!.points;
}

// ---------- Checking the files ----------

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
const isNumber = (value: unknown): value is number => Number.isFinite(value) && (value as number) >= 0;
const isTextOrNull = (value: unknown) => value === null || typeof value === "string";

/** Returns a list of problems. A missing fact is an error, never a guess. */
function checkFacts(facts: Facts): string[] {
  const problems: string[] = [];
  const need = (ok: boolean, name: string) => {
    if (!ok) problems.push(`facts.json: ${name} is missing or wrong. Run collect.ts again.`);
  };
  need(isText(facts.finalUrl), "finalUrl");
  need(Array.isArray(facts.warnings), "warnings");
  for (const id of MEASURED_AREAS) {
    const area = facts[id];
    if (area?.status === "not_checked") need(isText(area.reason), `${id}.reason`);
    else need(area?.status === "ok", `${id}.status`);
  }

  const { mobile, speed, accessibility, seo } = facts;
  /** A value can be null only when the reason is given. */
  const explained = (list: MobileFacts["notChecked"], id: string) =>
    Boolean(list?.some((check) => check.id === id && isText(check.reason)));
  if (mobile?.status === "ok") {
    need(isTextOrNull(mobile.viewportTag), "mobile.viewportTag");
    need(isNumber(mobile.viewportWidth), "mobile.viewportWidth");
    need(isNumber(mobile.contentWidth), "mobile.contentWidth");
    const { tapTargetFailures: taps, smallTextPercent: small } = mobile;
    need(taps === null ? explained(mobile.notChecked, "M3") : Array.isArray(taps), "mobile.tapTargetFailures");
    need(small === null ? explained(mobile.notChecked, "M4") : isNumber(small), "mobile.smallTextPercent");
  }
  if (speed?.status === "ok") {
    need(Array.isArray(speed.runs), "speed.runs");
    need(isNumber(speed.medianScore) && speed.medianScore <= 100, "speed.medianScore");
    need(isNumber(speed.largestContentfulPaintMs), "speed.largestContentfulPaintMs");
    need(isNumber(speed.cumulativeLayoutShift), "speed.cumulativeLayoutShift");
    need(isNumber(speed.totalBlockingTimeMs), "speed.totalBlockingTimeMs");
  }
  if (accessibility?.status === "ok") {
    const impacts = ["critical", "serious", "moderate", "minor"];
    const rules = accessibility.failedRules;
    need(Array.isArray(rules) && rules.every((rule) => impacts.includes(rule.impact)), "accessibility.failedRules");
    need(Array.isArray(accessibility.notChecked), "accessibility.notChecked");
  }
  if (seo?.status === "ok") {
    const { indexable } = seo;
    need(indexable === null ? explained(seo.notChecked, "S1") : typeof indexable === "boolean", "seo.indexable");
    need(Array.isArray(seo.h1), "seo.h1");
    for (const name of ["title", "metaDescription", "canonical", "shareImage"] as const) {
      need(isTextOrNull(seo[name]), `seo.${name}`);
    }
  }
  return problems;
}

/** Claude writes this file, so the messages say exactly what to correct. */
function checkJudgment(judgment: Judgment, rubric: Rubric): string[] {
  if (!Array.isArray(judgment?.answers)) return ['judgment.json: it needs a list called "answers".'];
  const problems: string[] = [];
  const ids = rubric.areas.filter((area) => area.decidedBy === "claude").flatMap((area) => area.items.map(({ id }) => id));
  for (const id of ids) {
    const count = judgment.answers.filter((answer) => answer?.id === id).length;
    if (count !== 1) problems.push(`judgment.json: ${id} needs exactly 1 answer, but has ${count}.`);
  }
  for (const answer of judgment.answers as Partial<Record<string, unknown>>[]) {
    const say = (text: string) => problems.push(`judgment.json: ${String(answer?.id)} ${text}`);
    if (!ids.includes(answer?.id as string)) {
      say("is not a judged question in rubric.json.");
      continue;
    }
    if (!Object.hasOwn(rubric.judgedAnswers, String(answer.answer))) say('must be "yes", "partly" or "no".');
    if (!isText(answer.evidence)) say("has no evidence.");
    if (answer.answer === "yes") continue;
    if (!isText(answer.problem)) say("has no problem.");
    if (!isText(answer.fix)) say("has no fix.");
    if (!(rubric.effortOrder as unknown[]).includes(answer.effort)) {
      say(`needs an effort: ${rubric.effortOrder.join(", ")}.`);
    }
  }
  return problems;
}

// ---------- Running it ----------

function readJson(path: string | URL, name: string): unknown {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new ReviewError(`Could not read ${name}.`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new ReviewError(`${name} is not valid JSON: ${(error as Error).message}`);
  }
}

function main(folder: string | undefined): void {
  if (!folder) throw new ReviewError("Give the review folder, such as: node score.ts roasted/example.com");
  const rubric = readJson(new URL("../rubric.json", import.meta.url), "rubric.json") as Rubric;
  const facts = readJson(join(folder, "facts.json"), "facts.json") as Facts;
  const judgment = readJson(join(folder, "judgment.json"), "judgment.json") as Judgment;
  const score = scoreReview(facts, judgment, rubric);
  writeFileSync(join(folder, "score.json"), `${JSON.stringify(score, null, 2)}\n`);
  const result = score.score === null ? "No score" : `${score.score}/100`;
  console.log(`${result}, from ${score.pointsChecked} of ${rubric.total} points checked. Saved score.json.`);
}

if (import.meta.main) {
  try {
    main(process.argv[2]);
  } catch (error) {
    if (!(error instanceof ReviewError)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  }
}
