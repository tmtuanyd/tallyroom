import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { DriverError, type AgentDriver } from "@/agent/driver";
import { ClaudeApiDriver } from "@/agent/drivers/claude-api";
import { ReplayDriver } from "@/agent/drivers/replay";
import { runAgent } from "@/agent/run";
import { AgentSession } from "@/agent/session";
import type { RunEvent } from "@/contracts/invoice";
import { isOpenForReview } from "@/domain/approval";
import { Prisma, type InvoiceStatus } from "@/generated/prisma/client";
import { recordingFor } from "@/recordings";
import { PAGE, sampleFiles, sampleInvoice } from "@/samples/invoices";
import { recordAudit } from "./audit";
import { db } from "./db";
import { env } from "./env";
import { AppError } from "./errors";
import { takeAllowance, WINDOW } from "./limits";
import { lockInvoice } from "./invoices";
import type { Log } from "./log";
import { WorkspaceRecords } from "./records";
import type { Workspace } from "./workspace";

const RUN_TIMEOUT_MS = 3 * 60_000;
/** A run older than this belongs to a process that died. */
const ABANDONED_AFTER_MS = RUN_TIMEOUT_MS + 30_000;
const json = (value: unknown) => value as Prisma.InputJsonValue;

export function isLiveAvailable(): boolean {
  return env().ANTHROPIC_API_KEY !== undefined && env().LIVE_RUNS_PER_VISITOR > 0;
}

/** Live when a key is set and both allowances have room; otherwise the recording, with the reason. */
async function chooseDriver(workspaceId: string, sampleId: string): Promise<{ driver: AgentDriver; notice: string | null }> {
  const { ANTHROPIC_API_KEY, LIVE_RUNS_PER_VISITOR, LIVE_RUNS_PER_DAY } = env();
  const recorded = (notice: string | null) => ({ driver: new ReplayDriver(recordingFor(sampleId), "watchable"), notice });
  if (!ANTHROPIC_API_KEY) return recorded(null);
  if (!(await takeAllowance(`runs:${workspaceId}`, LIVE_RUNS_PER_VISITOR, WINDOW.day))) {
    return recorded("You have used your live runs for today, so this is a recorded one.");
  }
  if (!(await takeAllowance("runs:all", LIVE_RUNS_PER_DAY, WINDOW.day))) {
    return recorded("The demo has used its live runs for today, so this is a recorded one.");
  }
  return { driver: new ClaudeApiDriver(new Anthropic({ apiKey: ANTHROPIC_API_KEY, maxRetries: 2 })), notice: null };
}

/**
 * Starts the agent on one invoice. Every step is stored before it is announced,
 * so a visitor who reloads or loses the stream finds the run where it is.
 * `finished` settles when the run is over, whether or not anyone is still listening.
 */
export async function startAgentRun(
  workspace: Workspace,
  invoiceId: string,
  emit: (event: RunEvent) => void,
  log: Log,
): Promise<{ finished: Promise<void> }> {
  const claimed = await claimInvoice(workspace.id, invoiceId);
  const { driver, notice } = await chooseDriver(workspace.id, claimed.sampleId);
  const run = await db().agentRun.create({
    data: { invoiceId, mode: driver.mode, model: driver.model, status: "running" },
  });
  emit({
    type: "started",
    notice,
    run: {
      id: run.id,
      mode: driver.mode,
      model: driver.model,
      status: "running",
      startedAt: run.startedAt.toISOString(),
      metrics: null,
      error: null,
      steps: [],
    },
  });
  const finished = carryOut({ workspaceId: workspace.id, invoiceId, runId: run.id, driver, claimed, emit, log });
  return { finished };
}

interface Claim {
  sampleId: string;
  /** Where the invoice goes back to if the run fails. */
  previous: InvoiceStatus;
}

async function claimInvoice(workspaceId: string, invoiceId: string): Promise<Claim> {
  return db().$transaction(async (tx) => {
    const row = await lockInvoice(tx, workspaceId, invoiceId, null);
    const isAbandoned = row.status === "READING" && Date.now() - row.statusChangedAt.getTime() > ABANDONED_AFTER_MS;
    if (row.status === "READING" && !isAbandoned) throw new AppError("conflict", "The agent is already reading this invoice.");
    if (row.status !== "NEW" && !isAbandoned && !isOpenForReview(row.status)) {
      throw new AppError("conflict", "This invoice is no longer open for review.");
    }
    await tx.agentRun.updateMany({
      where: { invoiceId, status: "running" },
      data: { status: "failed", error: "Interrupted", finishedAt: new Date() },
    });
    await tx.invoice.update({
      where: { id: invoiceId },
      data: { status: "READING", statusChangedAt: new Date(), version: { increment: 1 } },
    });
    return { sampleId: row.sampleId, previous: isAbandoned || row.status === "NEW" ? "NEW" : "IN_REVIEW" };
  });
}

async function carryOut(input: {
  workspaceId: string;
  invoiceId: string;
  runId: string;
  driver: AgentDriver;
  claimed: Claim;
  emit: (event: RunEvent) => void;
  log: Log;
}): Promise<void> {
  const { workspaceId, invoiceId, runId, driver, claimed, emit, log } = input;
  try {
    const image = await readFile(join(process.cwd(), "public", sampleFiles(sampleInvoice(claimed.sampleId)).page));
    const session = new AgentSession(
      invoiceId,
      { base64: image.toString("base64"), ...PAGE },
      new WorkspaceRecords(db(), workspaceId),
    );
    const { findings, steps, metrics } = await runAgent(
      driver,
      session,
      {
        onStart: ({ index, tool }) => emit({ type: "step_started", index, tool }),
        onFinish: async (step) => {
          await db().agentStep.create({ data: { ...step, runId, input: json(step.input), output: json(step.output) } });
          emit({ type: "step_finished", step });
        },
      },
      AbortSignal.timeout(RUN_TIMEOUT_MS),
    );
    const refused = steps.filter(({ outcome }) => outcome === "refused");
    await db().$transaction(async (tx) => {
      await tx.agentRun.update({
        where: { id: runId },
        // For a replay, the figures measured when it was recorded.
        data: { status: "finished", finishedAt: new Date(), metrics: metrics ?? recordingFor(claimed.sampleId).metrics },
      });
      await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          status: "IN_REVIEW",
          statusChangedAt: new Date(),
          version: { increment: 1 },
          extraction: json(findings.extraction),
          supplierId: findings.supplierId,
          orderNumber: findings.orderNumber,
          linePairs: json(findings.pairs),
          proposal: json(findings.proposal),
          corrections: [],
        },
      });
      const audit = { workspaceId, invoiceId, actor: { kind: "agent" } as const };
      for (const { tool, output } of refused) {
        await recordAudit(tx, { ...audit, action: "run.refused", summary: `Refused ${tool}: ${String(output.message)}`, data: { tool } });
      }
      await recordAudit(tx, {
        ...audit,
        action: "run.finished",
        summary: `Proposed to ${findings.proposal?.decision}: ${findings.proposal?.headline}`,
        data: { mode: driver.mode, model: driver.model, runId },
      });
    });
    log.info({ invoiceId, runId, mode: driver.mode, steps: steps.length, refused: refused.length, costUsd: metrics?.costUsd }, "run finished");
    emit({ type: "finished" });
  } catch (error) {
    log.error({ err: error, invoiceId, runId }, "run failed");
    const message = explain(error);
    await db().$transaction(async (tx) => {
      await tx.agentRun.update({ where: { id: runId }, data: { status: "failed", error: message, finishedAt: new Date() } });
      await tx.invoice.update({
        where: { id: invoiceId },
        data: { status: claimed.previous, statusChangedAt: new Date(), version: { increment: 1 } },
      });
      await recordAudit(tx, { workspaceId, invoiceId, actor: { kind: "agent" }, action: "run.failed", summary: `Could not finish: ${message}`, data: { runId } });
    });
    emit({ type: "failed", message });
  }
}

/** Says what happened without passing on internals. */
function explain(error: unknown): string {
  if (error instanceof DriverError) return error.message;
  if (error instanceof Anthropic.RateLimitError) return "The model is busy. Try again in a minute.";
  if (error instanceof Anthropic.APIError) return "The model could not be reached.";
  if (error instanceof DOMException && error.name === "TimeoutError") return "The run took too long and was stopped.";
  return "Something went wrong on our side.";
}
