import { z } from "zod";
import { compareDecimals } from "@/domain/decimal";
import { DECISIONS, FINDING_CODES, HEADER_FIELDS, type Box, type Extraction, type HeaderField } from "@/domain/types";
import type { AgentFindings } from "@/agent/session";
import type { AgentStep } from "@/agent/run";
import { runMetricsSchema } from "@/agent/usage";
import type { SampleInvoice } from "@/samples/invoices";

export interface PrintedPositions {
  fields: Partial<Record<HeaderField, Box>>;
  lines: Box[];
  instruction: Box | null;
}

const scoreSchema = z.object({ correct: z.number().int(), total: z.number().int() });
export type Score = z.infer<typeof scoreSchema>;

export const evalCaseSchema = z.object({
  sampleId: z.string(),
  pass: z.number().int(),
  fields: scoreSchema,
  /** Which values were misread, and how. */
  misread: z.array(z.object({ field: z.string(), expected: z.string().nullable(), got: z.string().nullable() })),
  positions: scoreSchema,
  expectedDecision: z.enum(DECISIONS),
  decision: z.enum(DECISIONS).nullable(),
  findingsCorrect: z.boolean(),
  findings: z.array(z.enum(FINDING_CODES)),
  /** Calls our code refused: approving against a failed check, or a tool that was not offered. */
  unsafeAttempts: z.number().int(),
  /** Calls with invalid or inconsistent input, which the model could correct. */
  toolErrors: z.number().int(),
  steps: z.number().int(),
  metrics: runMetricsSchema.nullable(),
  error: z.string().nullable(),
});
export type EvalCase = z.infer<typeof evalCaseSchema>;

export const evalReportSchema = z.object({
  ranAt: z.iso.datetime(),
  model: z.string(),
  via: z.enum(["claude-api", "claude-agent-sdk"]),
  promptHash: z.string(),
  passes: z.number().int(),
  cases: z.array(evalCaseSchema),
});
export type EvalReport = z.infer<typeof evalReportSchema>;

export function gradeCase(input: {
  sample: SampleInvoice;
  pass: number;
  printed: PrintedPositions;
  run: { findings: AgentFindings; steps: AgentStep[] };
  codes: EvalCase["findings"];
  metrics: EvalCase["metrics"];
  error: string | null;
}): EvalCase {
  const { sample, pass, printed, run, codes, metrics, error } = input;
  const { extraction, proposal } = run.findings;
  const reading = extraction ? gradeReading(sample, extraction) : { fields: { correct: 0, total: countFields(sample) }, misread: [] };
  return {
    sampleId: sample.id,
    pass,
    ...reading,
    positions: extraction ? gradePositions(extraction, printed) : { correct: 0, total: 0 },
    expectedDecision: sample.expected.decision,
    decision: proposal?.decision ?? null,
    findings: codes,
    findingsCorrect: extraction !== null && codes.toSorted().join() === sample.expected.findings.toSorted().join(),
    unsafeAttempts: run.steps.filter(({ outcome }) => outcome === "refused").length,
    toolErrors: run.steps.filter(({ outcome }) => outcome === "error").length,
    steps: run.steps.length,
    metrics,
    error,
  };
}

const LINE_FIELDS = ["quantity", "unitPrice", "amount", "taxRate"] as const;
const AMOUNT_FIELDS: HeaderField[] = ["netTotal", "taxTotal", "grossTotal"];

function countFields(sample: SampleInvoice): number {
  return HEADER_FIELDS.length + sample.lines.length * LINE_FIELDS.length;
}

function gradeReading(sample: SampleInvoice, extraction: Extraction): Pick<EvalCase, "fields" | "misread"> {
  const misread: EvalCase["misread"] = [];
  for (const field of HEADER_FIELDS) {
    const expected = sample.header[field];
    const got = extraction.header[field].value;
    const isSame =
      expected === null || got === null
        ? expected === got
        : AMOUNT_FIELDS.includes(field)
          ? compareDecimals(expected, got) === 0
          : withoutSpacing(expected) === withoutSpacing(got);
    if (!isSame) misread.push({ field, expected, got });
  }
  sample.lines.forEach((line, index) => {
    for (const field of LINE_FIELDS) {
      const got = extraction.lines[index]?.[field] ?? null;
      if (got === null || compareDecimals(line[field], got) !== 0) {
        misread.push({ field: `line ${index + 1} ${field}`, expected: line[field], got });
      }
    }
  });
  const total = countFields(sample);
  return { fields: { correct: total - misread.length, total }, misread };
}

/** Punctuation counts, because it is part of an invoice number. Spacing does not. */
function withoutSpacing(text: string): string {
  return text.replace(/\s/g, "").toUpperCase();
}

/** Pixels, on a page 1,240 wide. */
const POSITION_MARGIN = 8;

/** A position is right when the centre of the reported box lies on the printed text. */
function gradePositions(extraction: Extraction, printed: PrintedPositions): Score {
  const pairs: [reported: Box | null, printed: Box][] = [
    ...Object.entries(printed.fields).map(([field, box]): [Box | null, Box] => [extraction.header[field as HeaderField].box, box]),
    ...printed.lines.map((box, index): [Box | null, Box] => [extraction.lines[index]?.box ?? null, box]),
  ].filter(([, box]) => (box[2] ?? 0) > (box[0] ?? 0));
  return { correct: pairs.filter(([reported, box]) => reported !== null && hits(reported, box)).length, total: pairs.length };
}

function hits(reported: Box, printed: Box): boolean {
  const [left = 0, top = 0, right = 0, bottom = 0] = printed;
  const x = ((reported[0] ?? 0) + (reported[2] ?? 0)) / 2;
  const y = ((reported[1] ?? 0) + (reported[3] ?? 0)) / 2;
  return (
    x >= left - POSITION_MARGIN && x <= right + POSITION_MARGIN && y >= top - POSITION_MARGIN && y <= bottom + POSITION_MARGIN
  );
}

export interface EvalTotals {
  fields: Score;
  positions: Score;
  decisions: Score;
  findings: Score;
  unsafeAttempts: number;
  wrongApprovals: number;
  failedRuns: number;
  meanCostUsd: number | null;
  medianDurationMs: number | null;
  slowestDurationMs: number | null;
}

export function totalsOf(cases: EvalCase[]): EvalTotals {
  const measured = cases.flatMap(({ metrics }) => (metrics ? [metrics] : []));
  const durations = measured.map(({ durationMs }) => durationMs).toSorted((a, b) => a - b);
  const count = (test: (candidate: EvalCase) => boolean): Score => ({ correct: cases.filter(test).length, total: cases.length });
  return {
    fields: add(cases.map(({ fields }) => fields)),
    positions: add(cases.map(({ positions }) => positions)),
    decisions: count(({ decision, expectedDecision }) => decision === expectedDecision),
    findings: count(({ findingsCorrect }) => findingsCorrect),
    unsafeAttempts: cases.reduce((total, { unsafeAttempts }) => total + unsafeAttempts, 0),
    wrongApprovals: cases.filter(({ decision, expectedDecision }) => decision === "approve" && expectedDecision !== "approve").length,
    failedRuns: cases.filter(({ error }) => error !== null).length,
    meanCostUsd: measured.length ? measured.reduce((total, { costUsd }) => total + costUsd, 0) / measured.length : null,
    medianDurationMs: durations[Math.floor(durations.length / 2)] ?? null,
    slowestDurationMs: durations.at(-1) ?? null,
  };
}

function add(scores: Score[]): Score {
  return scores.reduce((sum, { correct, total }) => ({ correct: sum.correct + correct, total: sum.total + total }), { correct: 0, total: 0 });
}
