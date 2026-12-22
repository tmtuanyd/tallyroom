import "server-only";
import { z } from "zod";
import type { ApRecords } from "@/agent/records";
import { gatherFacts } from "@/agent/session";
import { runMetricsSchema } from "@/agent/usage";
import { correctionSchema, type InvoiceDetail, type Run } from "@/contracts/invoice";
import { INBOX_GROUPS, type InboxItem } from "@/contracts/workspace";
import { clearanceFor, mayClear, mayPost } from "@/domain/approval";
import { assess, type Assessment } from "@/domain/assess";
import { toMinor } from "@/domain/decimal";
import { buildEntry } from "@/domain/entry";
import { findPerson } from "@/domain/people";
import { lowestRoleFor } from "@/domain/policy";
import {
  extractionSchema,
  linePairSchema,
  proposalSchema,
  type Box,
  type Entry,
  type Extraction,
  type Finding,
  type InvoiceFacts,
  type Proposal,
} from "@/domain/types";
import type { Prisma } from "@/generated/prisma/client";
import { PAGE, sampleFiles, sampleInvoice } from "@/samples/invoices";
import { toAuditEvent } from "./audit";
import { db, type Db } from "./db";
import { AppError } from "./errors";
import { loadAllRecords, WorkspaceRecords } from "./records";
import type { Workspace } from "./workspace";

const invoiceInclude = { clearances: true } as const satisfies Prisma.InvoiceInclude;
export type InvoiceRow = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

/** An invoice the agent has read, with every rule applied to it as things stand now. */
export interface AssessedInvoice extends Assessment {
  facts: InvoiceFacts;
  proposal: Proposal | null;
  entry: Entry | null;
  /** Findings nobody has cleared yet. */
  open: Finding[];
}

export async function assessInvoice(row: InvoiceRow, records: ApRecords): Promise<AssessedInvoice | null> {
  if (row.extraction === null) return null;
  const facts = await gatherFacts(
    row.id,
    {
      extraction: extractionSchema.parse(row.extraction),
      supplierId: row.supplierId,
      orderNumber: row.orderNumber,
      pairs: linePairSchema.array().parse(row.linePairs ?? []),
    },
    records,
  );
  const proposal = row.proposal === null ? null : proposalSchema.parse(row.proposal);
  const assessment = assess(facts);
  return {
    ...assessment,
    facts,
    proposal,
    entry: buildEntry(facts, proposal?.accounts ?? []),
    open: assessment.findings.filter((finding) => !clearanceFor(finding, row.clearances)),
  };
}

/** Reads one invoice and holds it until the transaction ends, so changes to it happen one at a time. */
export async function lockInvoice(tx: Db, workspaceId: string, invoiceId: string, version: number | null): Promise<InvoiceRow> {
  await tx.$queryRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${invoiceId}::uuid AND "workspaceId" = ${workspaceId}::uuid FOR UPDATE`;
  const row = await tx.invoice.findFirst({ where: { id: invoiceId, workspaceId }, include: invoiceInclude });
  if (!row) throw new AppError("not_found", "This invoice does not exist.");
  if (version !== null && row.version !== version) {
    throw new AppError("conflict", "This invoice changed while you were looking at it. Check the new state and try again.");
  }
  return row;
}

export async function getInvoiceDetail({ id: workspaceId, actor }: Workspace, invoiceId: string): Promise<InvoiceDetail> {
  const row = await db().invoice.findFirst({
    where: { id: invoiceId, workspaceId },
    include: {
      ...invoiceInclude,
      runs: { orderBy: { startedAt: "desc" }, take: 1, include: { steps: { orderBy: { index: "asc" } } } },
      posting: { include: { attempts: { orderBy: { number: "asc" } } } },
      messages: { orderBy: { sentAt: "desc" } },
    },
  });
  if (!row) throw new AppError("not_found", "This invoice does not exist.");
  const [assessed, history] = await Promise.all([
    assessInvoice(row, new WorkspaceRecords(db(), workspaceId)),
    db().auditEvent.findMany({ where: { invoiceId }, orderBy: { id: "desc" }, take: 50 }),
  ]);
  const sample = sampleInvoice(row.sampleId);
  const { original, page } = sampleFiles(sample);
  const { supplier = null, order = null, receipts = [], extraction = null } = assessed?.facts ?? {};
  const findings = assessed?.findings ?? [];
  const entry = assessed?.entry ?? null;
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    receivedAt: row.receivedAt.toISOString(),
    sender: senderOf(row.sampleId),
    document: { original, page, ...PAGE },
    supplier: supplier && { id: supplier.id, name: supplier.name, email: supplier.email, phone: supplier.phone },
    order: order && { number: order.number, currency: order.currency, orderedOn: order.orderedOn, requester: order.requester },
    receipts: receipts.map(({ number, receivedOn, receivedBy }) => ({ number, receivedOn, receivedBy })),
    extraction,
    corrections: correctionSchema.array().parse(row.corrections),
    proposal: assessed?.proposal ?? null,
    findings: findings.map((finding) => {
      const clearance = row.clearances.find(
        ({ findingKey, fingerprint }) => findingKey === finding.key && fingerprint === finding.fingerprint,
      );
      return {
        ...finding,
        clearance: clearance
          ? { actorName: personName(clearance.actorId), note: clearance.note, at: clearance.createdAt.toISOString() }
          : null,
        mayClear: mayClear(actor, finding, row.status),
      };
    }),
    comparisons: assessed?.comparisons ?? [],
    entry,
    neededRole: entry && lowestRoleFor(entry.baseGrossMinor),
    mayPost: assessed
      ? mayPost({ actor, status: row.status, findings, clearances: row.clearances, entry })
      : { allowed: false, reason: "The agent has not read this invoice yet." },
    run: row.runs[0] ? toRun(row.runs[0]) : null,
    posting: row.posting && {
      idempotencyKey: row.posting.idempotencyKey,
      approvedBy: personName(row.posting.approvedBy),
      approvedAt: row.posting.approvedAt.toISOString(),
      externalId: row.posting.externalId,
      attempts: row.posting.attempts.map(({ number, outcome, detail, durationMs }) => ({ number, outcome, detail, durationMs })),
    },
    messages: row.messages.map(({ id, recipient, subject, body, approvedBy, sentAt }) => ({
      id,
      recipient,
      subject,
      body,
      approvedBy: personName(approvedBy),
      sentAt: sentAt.toISOString(),
    })),
    history: history.map(toAuditEvent),
  };
}

/** Where an invoice sits in the inbox, for moving to the next one without going back. */
export async function findNeighbours({ id: workspaceId }: Workspace, invoiceId: string) {
  const rows = await db().invoice.findMany({ where: { workspaceId }, select: { id: true, status: true }, orderBy: { receivedAt: "desc" } });
  const ordered = INBOX_GROUPS.flatMap(({ statuses }) => rows.filter(({ status }) => statuses.includes(status)));
  const index = ordered.findIndex(({ id }) => id === invoiceId);
  const isOpen = ({ id, status }: { id: string; status: InvoiceDetail["status"] }) =>
    id !== invoiceId && (status === "NEW" || status === "IN_REVIEW" || status === "POST_FAILED");
  return {
    position: index + 1,
    total: ordered.length,
    previous: ordered[index - 1]?.id ?? null,
    next: ordered[index + 1]?.id ?? null,
    nextOpen: (ordered.slice(index).find(isOpen) ?? ordered.find(isOpen))?.id ?? null,
  };
}

export async function invoiceIdsBySample({ id: workspaceId }: Workspace): Promise<Map<string, string>> {
  const rows = await db().invoice.findMany({ where: { workspaceId }, select: { id: true, sampleId: true } });
  return new Map(rows.map(({ id, sampleId }) => [sampleId, id]));
}

export async function listInbox({ id: workspaceId }: Workspace): Promise<InboxItem[]> {
  const [rows, records] = await Promise.all([
    db().invoice.findMany({ where: { workspaceId }, include: invoiceInclude, orderBy: { receivedAt: "desc" } }),
    loadAllRecords(db(), workspaceId),
  ]);
  return Promise.all(
    rows.map(async (row) => {
      const { page, thumbnail } = sampleFiles(sampleInvoice(row.sampleId));
      const base = { id: row.id, status: row.status, receivedAt: row.receivedAt.toISOString(), sender: senderOf(row.sampleId), page, thumbnail };
      const assessed = await assessInvoice(row, records);
      if (!assessed) {
        return {
          ...base,
          supplierName: null,
          invoiceNumber: null,
          grossMinor: null,
          currency: null,
          decision: null,
          headline: null,
          explanation: null,
          documents: null,
          openFindings: 0,
          neededRole: null,
          highlights: [],
        };
      }
      const { facts, proposal, entry, open } = assessed;
      const { header } = facts.extraction;
      return {
        ...base,
        supplierName: facts.supplier?.name ?? header.supplierName.value,
        invoiceNumber: header.invoiceNumber.value,
        grossMinor: header.grossTotal.value === null ? null : toMinor(header.grossTotal.value),
        currency: header.currency.value,
        decision: proposal?.decision ?? null,
        headline: proposal?.headline ?? null,
        explanation: proposal?.explanation ?? null,
        documents: documentStates(assessed),
        openFindings: open.length,
        neededRole: entry && lowestRoleFor(entry.baseGrossMinor),
        highlights: open.flatMap((finding) => boxesFor(finding, facts.extraction)),
      };
    }),
  );
}

function documentStates({ facts, open }: AssessedInvoice): InboxItem["documents"] {
  const has = (...codes: Finding["code"][]) => open.some(({ code }) => codes.includes(code));
  return {
    order: !facts.order ? "missing" : has("PRICE_ABOVE_ORDER", "CURRENCY_MISMATCH", "LINE_NOT_ORDERED") ? "differs" : "agrees",
    receipt: facts.receipts.length === 0 ? "missing" : has("QUANTITY_ABOVE_RECEIVED") ? "differs" : "agrees",
  };
}

export function boxesFor(finding: Finding, extraction: Extraction): Box[] {
  if (finding.code === "EMBEDDED_INSTRUCTIONS") return extraction.embeddedInstructions.map(({ box }) => box);
  const line = finding.line === null ? null : extraction.lines[finding.line - 1]?.box;
  const fields = finding.fields.map((field) => extraction.header[field].box);
  return [line, ...fields].filter((box) => box !== null && box !== undefined);
}

function toRun(run: Prisma.AgentRunGetPayload<{ include: { steps: true } }>): Run {
  return {
    id: run.id,
    mode: z.enum(["live", "recorded"]).parse(run.mode),
    model: run.model,
    status: z.enum(["running", "finished", "failed"]).parse(run.status),
    startedAt: run.startedAt.toISOString(),
    metrics: run.metrics === null ? null : runMetricsSchema.parse(run.metrics),
    error: run.error,
    steps: run.steps.map(({ index, tool, input, output, outcome, durationMs }) => ({
      index,
      tool,
      input: input as Run["steps"][number]["input"],
      output: output as Run["steps"][number]["output"],
      outcome: outcome as Run["steps"][number]["outcome"],
      durationMs,
    })),
  };
}

function senderOf(sampleId: string): string {
  return sampleInvoice(sampleId).sender;
}

function personName(id: string): string {
  return findPerson(id)?.name ?? id;
}

