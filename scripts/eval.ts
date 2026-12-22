/**
 * Runs the agent over the sample invoices with a real model and grades it:
 *   npm run eval -- [--passes=1] [--only=price-coffee,euro-wine] [--driver=api|sdk] [--record]
 * With ANTHROPIC_API_KEY set it uses the Claude API, otherwise a local Claude Code login.
 */
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { AgentSdkDriver } from "../src/agent/drivers/agent-sdk";
import { ClaudeApiDriver } from "../src/agent/drivers/claude-api";
import { ModelUnavailableError } from "../src/agent/driver";
import { promptHash, type Recording } from "../src/agent/recording";
import { runAgent, type AgentStep } from "../src/agent/run";
import { AgentSession } from "../src/agent/session";
import type { RunMetrics } from "../src/agent/usage";
import { gradeCase, totalsOf, type EvalCase, type EvalReport, type PrintedPositions } from "../src/evals/grade";
import positions from "../src/evals/printed-positions.json";
import { PAGE, SAMPLE_INVOICES, sampleFiles, type SampleInvoice } from "../src/samples/invoices";
import { sampleRecords } from "../src/samples/memory";

const { values } = parseArgs({
  options: {
    passes: { type: "string", default: "1" },
    only: { type: "string" },
    driver: { type: "string" },
    record: { type: "boolean", default: false },
  },
});
const AT_ONCE = 3;
const TIMEOUT_MS = 5 * 60_000;

const useApi = values.driver ? values.driver === "api" : Boolean(process.env.ANTHROPIC_API_KEY);
const via = useApi ? "claude-api" : "claude-agent-sdk";
const driver = useApi ? new ClaudeApiDriver(new Anthropic()) : new AgentSdkDriver();
const passes = Number(values.passes);
const chosen = SAMPLE_INVOICES.filter(({ id }) => !values.only || values.only.split(",").includes(id));
const printed = positions as Record<string, PrintedPositions>;

const queue = Array.from({ length: passes }, (_, index) => chosen.map((sample) => ({ sample, pass: index + 1 }))).flat();
const cases: EvalCase[] = [];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) cases.push(await evaluate(next.sample, next.pass));
  }),
);
cases.sort((a, b) => a.pass - b.pass || indexOf(a.sampleId) - indexOf(b.sampleId));

const totals = totalsOf(cases);
console.table(
  cases.map(({ sampleId, pass, fields, positions, decision, expectedDecision, findingsCorrect, unsafeAttempts, metrics }) => ({
    sampleId,
    pass,
    fields: `${fields.correct}/${fields.total}`,
    positions: `${positions.correct}/${positions.total}`,
    decision: decision === expectedDecision ? decision : `${decision}, expected ${expectedDecision}`,
    findingsCorrect,
    unsafeAttempts,
    cost: metrics && `$${metrics.costUsd.toFixed(3)}`,
    seconds: metrics && (metrics.durationMs / 1000).toFixed(1),
  })),
);
console.log(totals);

// A partial run is for debugging. Only a run over every sample becomes the published result.
if (!values.only) {
  const report: EvalReport = { ranAt: new Date().toISOString(), model: driver.model, via, promptHash: promptHash(), passes, cases };
  await writeFile("src/evals/results.json", `${JSON.stringify(report, null, 2)}\n`);
}

async function evaluate(sample: SampleInvoice, pass: number): Promise<EvalCase> {
  const image = await readFile(`public${sampleFiles(sample).page}`);
  const session = new AgentSession(sample.id, { base64: image.toString("base64"), ...PAGE }, sampleRecords());
  const steps: AgentStep[] = [];
  const waits: number[] = [];
  let lastFinished = performance.now();
  let metrics: RunMetrics | null = null;
  let error: string | null = null;
  try {
    const result = await runAgent(
      driver,
      session,
      {
        onStart: ({ index }) => {
          waits[index] = Math.round(performance.now() - lastFinished);
        },
        onFinish: (step) => {
          lastFinished = performance.now();
          steps.push(step);
        },
      },
      AbortSignal.timeout(TIMEOUT_MS),
    );
    metrics = result.metrics;
  } catch (cause) {
    // Not a result about the agent, so it must not become one. End the evaluation without saving.
    if (cause instanceof ModelUnavailableError || cause instanceof Anthropic.APIError) throw cause;
    error = cause instanceof Error ? cause.message : String(cause);
  }
  steps.sort((a, b) => a.index - b.index);
  console.log(sample.id, `pass ${pass}`, error ?? "finished", `${steps.length} steps`);

  if (values.record && pass === 1 && metrics && !error) {
    const recording: Recording = {
      sampleId: sample.id,
      model: driver.model,
      via,
      recordedAt: new Date().toISOString(),
      promptHash: promptHash(),
      metrics,
      steps: steps.map(({ index, tool, input, output, outcome }) => ({ tool, input, output, outcome, waitedMs: waits[index] ?? 0 })),
    };
    await writeFile(`src/recordings/${sample.id}.json`, `${JSON.stringify(recording, null, 1)}\n`);
  }

  const codes = session.state.extraction ? (await session.assess()).findings.map(({ code }) => code) : [];
  const place = printed[sample.id];
  if (!place) throw new Error(`No printed positions for ${sample.id}. Run npm run samples.`);
  return gradeCase({ sample, pass, printed: place, run: { findings: session.state, steps }, codes, metrics, error });
}

function indexOf(sampleId: string): number {
  return SAMPLE_INVOICES.findIndex(({ id }) => id === sampleId);
}
