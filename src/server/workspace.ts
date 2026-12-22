import "server-only";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { ReplayDriver } from "@/agent/drivers/replay";
import { runAgent, type AgentRunResult } from "@/agent/run";
import { AgentSession } from "@/agent/session";
import { DEFAULT_PERSON, findPerson } from "@/domain/people";
import type { Actor } from "@/domain/approval";
import { normalizeInvoiceNumber } from "@/domain/duplicates";
import { Prisma } from "@/generated/prisma/client";
import { recordingFor } from "@/recordings";
import { PAGE, SAMPLE_INVOICES, type SampleInvoice } from "@/samples/invoices";
import { sampleRecords } from "@/samples/memory";
import { BILLS, ORDERS, RECEIPTS, SUPPLIERS } from "@/samples/records";
import { recordAudit } from "./audit";
import { db } from "./db";
import { env } from "./env";
import { AppError } from "./errors";
import { takeAllowance, WINDOW } from "./limits";
import { log } from "./log";

export const WORKSPACE_HOURS = 24;

export interface Workspace {
  id: string;
  actor: Actor;
  accountingMode: string;
  expiresAt: Date;
}

/** Only hashes are stored, so a copy of the database does not open anyone's workspace. */
function hash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** A second, read-only credential for MCP clients. It cannot be turned back into the session token. */
export function mcpTokenFor(sessionToken: string): string {
  return `tr_mcp_${createHmac("sha256", sessionToken).update("mcp").digest("base64url")}`;
}

export async function findWorkspace(token: string): Promise<Workspace | null> {
  return toWorkspace(await db().workspace.findUnique({ where: { tokenHash: hash(token) } }));
}

export async function findWorkspaceForMcp(mcpToken: string): Promise<Workspace | null> {
  return toWorkspace(await db().workspace.findUnique({ where: { mcpTokenHash: hash(mcpToken) } }));
}

function toWorkspace(row: Prisma.WorkspaceGetPayload<object> | null): Workspace | null {
  if (!row || row.expiresAt <= new Date()) return null;
  const actor = findPerson(row.actorId);
  if (!actor) throw new Error(`Unknown person ${row.actorId}`);
  return { id: row.id, actor, accountingMode: row.accountingMode, expiresAt: row.expiresAt };
}

/** The visitor's workspace, created on their first visit. */
export async function openWorkspace(token: string, clientAddress: string): Promise<Workspace> {
  const existing = await findWorkspace(token);
  if (existing) return existing;

  if (!(await takeAllowance(`workspace:${hash(clientAddress)}`, env().WORKSPACES_PER_IP_HOUR, WINDOW.hour))) {
    throw new AppError("rate_limited", "Too many new demo workspaces from your network. Try again in an hour.");
  }
  await removeExpired(token);
  if ((await db().workspace.count()) >= env().WORKSPACE_LIMIT) {
    throw new AppError("busy", "The demo is full at the moment. Try again later.");
  }
  try {
    await createWorkspace(token);
  } catch (error) {
    // Two first requests at once: the other one created it.
    const isTaken = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
    if (!isTaken) throw error;
  }
  const created = await findWorkspace(token);
  if (!created) throw new Error("The workspace vanished right after it was created");
  return created;
}

export async function resetWorkspace(token: string, clientAddress: string): Promise<void> {
  await db().workspace.deleteMany({ where: { tokenHash: hash(token) } });
  await openWorkspace(token, clientAddress);
}

/** Runs whenever a workspace is created, in small batches, so no scheduler is needed. */
async function removeExpired(token: string): Promise<void> {
  const now = new Date();
  await db().workspace.deleteMany({ where: { tokenHash: hash(token), expiresAt: { lte: now } } });
  const removed = await db().$executeRaw`
    DELETE FROM "Workspace" WHERE "id" IN (SELECT "id" FROM "Workspace" WHERE "expiresAt" <= ${now} ORDER BY "expiresAt" LIMIT 25)`;
  await db().usageCounter.deleteMany({ where: { windowStart: { lt: new Date(now.getTime() - 2 * WINDOW.day) } } });
  if (removed > 0) log.info({ removed }, "expired workspaces removed");
}

type Seed = { sample: SampleInvoice; run: AgentRunResult | null };
let seeds: Promise<Seed[]> | null = null;

/** Replays the recordings once per process. Every new workspace starts from the result. */
function loadSeeds(): Promise<Seed[]> {
  seeds ??= Promise.all(
    SAMPLE_INVOICES.map(async (sample) => {
      if (sample.startsUnread) return { sample, run: null };
      const session = new AgentSession(sample.id, { base64: "", ...PAGE }, sampleRecords());
      const driver = new ReplayDriver(recordingFor(sample.id), "instant");
      return { sample, run: await runAgent(driver, session, {}, new AbortController().signal) };
    }),
  );
  return seeds;
}

const json = (value: unknown) => value as Prisma.InputJsonValue;
const day = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

async function createWorkspace(token: string): Promise<void> {
  const workspaceId = randomUUID();
  const seeded = (await loadSeeds()).map((seed) => ({ ...seed, invoiceId: randomUUID(), runId: randomUUID() }));
  const read = seeded.flatMap(({ run, ...rest }) => (run ? [{ ...rest, run }] : []));
  await db().$transaction(
    async (tx) => {
      await tx.workspace.create({
        data: {
          id: workspaceId,
          tokenHash: hash(token),
          mcpTokenHash: hash(mcpTokenFor(token)),
          actorId: DEFAULT_PERSON,
          expiresAt: new Date(Date.now() + WORKSPACE_HOURS * WINDOW.hour),
        },
      });
      await tx.supplier.createMany({ data: SUPPLIERS.map((supplier) => ({ ...supplier, workspaceId })) });
      await tx.purchaseOrder.createMany({
        data: ORDERS.map(({ lines: _, orderedOn, ...order }) => ({ ...order, workspaceId, orderedOn: day(orderedOn) })),
      });
      await tx.purchaseOrderLine.createMany({
        data: ORDERS.flatMap(({ number, lines }) => lines.map((line) => ({ ...line, workspaceId, orderNumber: number }))),
      });
      await tx.goodsReceipt.createMany({
        data: RECEIPTS.map(({ receivedOn, lines, ...receipt }) => ({ ...receipt, workspaceId, receivedOn: day(receivedOn), lines: json(lines) })),
      });
      await tx.bill.createMany({
        data: BILLS.map(({ invoiceDate, orderLines, postedAt, ...bill }) => ({
          ...bill,
          workspaceId,
          normalizedNumber: normalizeInvoiceNumber(bill.invoiceNumber),
          invoiceDate: day(invoiceDate),
          orderLines: json(orderLines),
          postedAt: new Date(postedAt),
        })),
      });
      await tx.invoice.createMany({
        data: seeded.map(({ sample, run, invoiceId }) => ({
          id: invoiceId,
          workspaceId,
          sampleId: sample.id,
          receivedAt: new Date(sample.receivedAt),
          status: run ? ("IN_REVIEW" as const) : ("NEW" as const),
          extraction: run ? json(run.findings.extraction) : Prisma.DbNull,
          supplierId: run?.findings.supplierId ?? null,
          orderNumber: run?.findings.orderNumber ?? null,
          linePairs: run ? json(run.findings.pairs) : Prisma.DbNull,
          proposal: run ? json(run.findings.proposal) : Prisma.DbNull,
        })),
      });
      await tx.agentRun.createMany({
        data: read.map(({ sample, runId, invoiceId }) => {
          const { model, metrics } = recordingFor(sample.id);
          return { id: runId, invoiceId, mode: "recorded", model, status: "finished", finishedAt: new Date(), metrics };
        }),
      });
      await tx.agentStep.createMany({
        data: read.flatMap(({ run, runId }) =>
          run.steps.map(({ input, output, ...step }) => ({ ...step, runId, input: json(input), output: json(output) })),
        ),
      });
      await recordAudit(tx, {
        workspaceId,
        invoiceId: null,
        actor: { kind: "system" },
        action: "workspace.created",
        summary: `Loaded sample data. ${read.length} of ${seeded.length} invoices were read in advance from recorded runs`,
        data: {},
      });
      await tx.auditEvent.createMany({
        data: read.map(({ run, invoiceId }) => ({
          workspaceId,
          invoiceId,
          actorKind: "agent",
          actorId: "agent",
          action: "run.finished",
          summary: `Proposed to ${run.findings.proposal?.decision}: ${run.findings.proposal?.headline}`,
          data: { mode: "recorded" },
        })),
      });
    },
    { timeout: 20_000 },
  );
  log.info({ workspaceId }, "workspace created");
}
