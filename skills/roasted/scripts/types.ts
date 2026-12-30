// The shapes of the files that the steps pass to each other.
// Types only: nothing in this file runs.

// ---------- rubric.json ----------

export type Answer = "yes" | "partly" | "no";
export type Effort = "small" | "medium" | "large";
export type Impact = "critical" | "serious" | "moderate" | "minor";

/** Up to and including `max`, the check earns `points`. `null` means no upper limit. */
export interface Band {
  max: number | null;
  points: number;
}

export interface RubricItem {
  id: string;
  points: number;
  /** Judged items have a question. Measured items have a check. */
  question?: string;
  /** What earns a yes, so that two reviews of the same page agree. */
  yesWhen?: string;
  check?: string;
  bands?: Band[];
  otherLengthPoints?: number;
  excludeRules?: string[];
  deductions?: Record<Impact, number>;
  /** The words for a measured item that loses points. Claude writes them for judged items. */
  problem?: string;
  fix?: string;
  effort?: Effort;
  /** Better advice for some axe rules. Other rules use `fix`. */
  ruleFixes?: Record<string, { fix: string; effort: Effort }>;
  /** Advice for each speed number that is worse than `good`. */
  metrics?: { fact: SpeedMetric; good: number; fix: string }[];
}

export type SpeedMetric = "largestContentfulPaintMs" | "totalBlockingTimeMs" | "cumulativeLayoutShift";

export interface RubricArea {
  id: string;
  name: string;
  points: number;
  decidedBy: "claude" | "script";
  critic: string;
  items: RubricItem[];
}

export interface Labels {
  roast: string;
  polite: string;
}

export interface Rubric {
  version: string;
  total: number;
  minimumCheckedPoints: number;
  judgedAnswers: Record<Answer, number>;
  effortOrder: Effort[];
  fixesShown: number;
  labels: (Labels & { min: number })[];
  areas: RubricArea[];
}

// ---------- facts.json (written by collect.ts) ----------

/** A whole area that could not be measured. */
export interface AreaNotChecked {
  status: "not_checked";
  reason: string;
}

/** One check that could not be done, inside an area where the others worked. */
export interface CheckNotDone {
  /** A rubric id such as "M3", or an axe rule id such as "color-contrast". */
  id: string;
  reason: string;
  /** How many elements this affects, when that is known. */
  count?: number;
}

export interface MobileFacts {
  status: "ok";
  /** `null` means the page has no viewport tag. */
  viewportTag: string | null;
  viewportWidth: number;
  contentWidth: number;
  /** `null` means M3 was not checked. The reason is in `notChecked`. */
  tapTargetFailures: { selector: string; text: string }[] | null;
  /** From 0 to 100. `null` means M4 was not checked. The reason is in `notChecked`. */
  smallTextPercent: number | null;
  notChecked?: CheckNotDone[];
}

export interface SpeedFacts {
  status: "ok";
  /** Lighthouse performance scores, from 0 to 100. */
  runs: number[];
  medianScore: number;
  largestContentfulPaintMs: number;
  cumulativeLayoutShift: number;
  totalBlockingTimeMs: number;
}

export interface FailedRule {
  id: string;
  impact: Impact;
  help: string;
  count: number;
  /** Selectors of a few elements that fail. */
  examples: string[];
}

export interface AccessibilityFacts {
  status: "ok";
  failedRules: FailedRule[];
  notChecked: CheckNotDone[];
}

/** In this area, `null` for a tag means the page does not have it. */
export interface SeoFacts {
  status: "ok";
  /** `null` means S1 was not checked. The reason is in `notChecked`. */
  indexable: boolean | null;
  /** What stops search engines, such as "noindex" or "robots.txt". */
  blockedBy: string | null;
  title: string | null;
  metaDescription: string | null;
  h1: string[];
  canonical: string | null;
  shareImage: string | null;
  notChecked?: CheckNotDone[];
}

export interface Facts {
  note?: string;
  requestedUrl: string;
  finalUrl: string;
  httpStatus: number;
  /** ISO 8601 date and time. */
  collectedAt: string;
  warnings: string[];
  mobile: MobileFacts | AreaNotChecked;
  speed: SpeedFacts | AreaNotChecked;
  accessibility: AccessibilityFacts | AreaNotChecked;
  seo: SeoFacts | AreaNotChecked;
}

// ---------- judgment.json (written by Claude) ----------

/** "yes" needs evidence. "partly" and "no" also need a problem and a fix. */
export type JudgedAnswer =
  | { id: string; answer: "yes"; evidence: string }
  | {
      id: string;
      answer: "partly" | "no";
      problem: string;
      evidence: string;
      fix: string;
      effort: Effort;
    };

export interface Judgment {
  answers: JudgedAnswer[];
}

// ---------- score.json (written by score.ts) ----------

export interface Finding {
  /** The rubric id that lost points. Accessibility adds the axe rule: "A1:image-alt". */
  id: string;
  /** The rubric area, such as "mobile". */
  area: string;
  pointsLost: number;
  problem: string;
  evidence: string;
  fix: string;
  effort: Effort;
}

export interface AreaScore {
  id: string;
  name: string;
  pointsEarned: number;
  /** Smaller than the area's full points when something was not checked. */
  pointsChecked: number;
}

export interface NotScored extends CheckNotDone {
  /** What was not checked, in words. */
  name: string;
}

export interface Score {
  finalUrl: string;
  /** `null` when too few points were checked to give a fair score. */
  score: number | null;
  /** 0 to 10, higher is worse. Only Roast mode shows it. `null` when there is no score. */
  burnLevel: number | null;
  labels: Labels | null;
  pointsEarned: number;
  pointsChecked: number;
  /** Things the reader must know, such as a cookie banner that covers the page. */
  warnings: string[];
  areas: AreaScore[];
  /** Every finding, most important first. The report shows only the first few. */
  findings: Finding[];
  notChecked: NotScored[];
}
