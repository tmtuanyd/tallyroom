import "server-only";
import { formatMoney } from "@/domain/format";
import { mayPost } from "@/domain/approval";
import { approvalLimitMinor } from "@/domain/policy";
import { normalizeInvoiceNumber } from "@/domain/duplicates";
import { BASE_CURRENCY, entrySchema, linePairSchema, extractionSchema, type Entry } from "@/domain/types";
import type { Prisma } from "@/generated/prisma/client";
import { deliverBill, DELIVERY_POLICY, type DeliveryResult } from "@/integrations/accounting/deliver";
import { MockAccounting } from "@/integrations/accounting/mock";
import { accountingModeSchema } from "@/contracts/workspace";
import { recordAudit } from "./audit";
import { db, type Db } from "./db";
import { AppError } from "./errors";
import { assessInvoice, lockInvoice, type InvoiceRow } from "./invoices";
import { WorkspaceRecords } from "./records";
import type { Workspace } from "./workspace";

/** A post still "in progress" after this long belongs to a process that died. */
const ABANDONED_AFTER_MS = 60_000;

/**
 * Approves and posts one invoice in three steps:
 *  1. In a transaction: check everything, fix the entry and its key, mark it POSTING.
 *  2. Outside any transaction: talk to the accounting system, which may be slow or fail.
 *  3. In a transaction: write down the outcome.
 * If the process dies between them, the same entry and key can be sent again.
 */
export async function post(workspace: Workspace, invoiceId: string, version: number): Promise<void> {
  const posting = await db().$transaction((tx) => beginPosting(tx, workspace, invoiceId, version));

  const result = await deliverBill({
    system: new MockAccounting(db(), workspace.id, accountingModeSchema.parse(workspace.accountingMode)),
    entry: posting.entry,
    idempotencyKey: posting.idempotencyKey,
    policy: DELIVERY_POLICY,
    firstAttempt: posting.nextAttempt,
    onAttempt: async (attempt) => {
      await db().postingAttempt.create({ data: { postingId: posting.id, ...attempt } });
    },
  });

  await db().$transaction((tx) => finishPosting(tx, workspace, invoiceId, posting, result));
}

interface OpenPosting {
  id: string;
  idempotencyKey: string;
  entry: Entry;
  nextAttempt: number;
}

async function beginPosting(tx: Db, workspace: Workspace, invoiceId: string, version: number): Promise<OpenPosting> {
  const row = await lockInvoice(tx, workspace.id, invoiceId, version);
  const { actor } = workspace;
  const existing = await tx.posting.findUnique({ where: { invoiceId }, include: { attempts: { orderBy: { number: "desc" }, take: 1 } } });

  if (existing) {
    const isAbandoned = row.status === "POSTING" && Date.now() - row.statusChangedAt.getTime() > ABANDONED_AFTER_MS;
    if (row.status !== "POST_FAILED" && !isAbandoned) {
      throw new AppError("conflict", row.status === "POSTED" ? "This invoice is already posted." : "This invoice is being posted.");
    }
    const entry = entrySchema.parse(existing.entry);
    if (entry.baseGrossMinor > approvalLimitMinor(actor.role)) throw new AppError("forbidden", "This amount is above your limit.");
    await markPosting(tx, row);
    await recordAudit(tx, {
      workspaceId: workspace.id,
      invoiceId,
      actor: { kind: "person", id: actor.id },
      action: "posting.retried",
      summary: "Tried to post again with the same key",
      data: { idempotencyKey: existing.idempotencyKey },
    });
    return { id: existing.id, idempotencyKey: existing.idempotencyKey, entry, nextAttempt: (existing.attempts[0]?.number ?? 0) + 1 };
  }

  const assessed = await assessInvoice(row, new WorkspaceRecords(tx, workspace.id));
  if (!assessed?.entry) throw new AppError("conflict", "The ledger entry is not complete.");
  const { findings, entry } = assessed;
  const verdict = mayPost({ actor, status: row.status, findings, clearances: row.clearances, entry });
  if (!verdict.allowed) throw new AppError("forbidden", verdict.reason);

  await markPosting(tx, row);
  // One key per invoice, not per click. That is what makes a second attempt harmless.
  const created = await tx.posting.create({
    data: { invoiceId, idempotencyKey: `tallyroom-invoice-${invoiceId}`, entry: entry as unknown as Prisma.InputJsonValue, approvedBy: actor.id },
  });
  await recordAudit(tx, {
    workspaceId: workspace.id,
    invoiceId,
    actor: { kind: "person", id: actor.id },
    action: "posting.approved",
    summary: `Approved ${formatMoney(entry.baseGrossMinor, BASE_CURRENCY)} for posting`,
    data: { entry: entry as unknown as Prisma.InputJsonValue, idempotencyKey: created.idempotencyKey },
  });
  // Read back through the schema: a retry does the same, so both send identical bytes.
  return { id: created.id, idempotencyKey: created.idempotencyKey, entry: entrySchema.parse(created.entry), nextAttempt: 1 };
}

async function markPosting(tx: Db, row: InvoiceRow): Promise<void> {
  await tx.invoice.update({
    where: { id: row.id },
    data: { status: "POSTING", statusChangedAt: new Date(), version: { increment: 1 } },
  });
}

async function finishPosting(
  tx: Db,
  { id: workspaceId }: Workspace,
  invoiceId: string,
  { id, entry }: OpenPosting,
  result: DeliveryResult,
): Promise<void> {
  const row = await lockInvoice(tx, workspaceId, invoiceId, null);
  // Someone retried an abandoned post and has already finished it.
  if (row.status !== "POSTING") return;
  const audit = { workspaceId, invoiceId, actor: { kind: "system" } as const };
  const change = { statusChangedAt: new Date(), version: { increment: 1 } };

  switch (result.status) {
    case "recorded": {
      const { externalId } = result;
      await tx.posting.update({ where: { id }, data: { externalId } });
      await tx.bill.create({ data: { ...billFrom(row, entry), workspaceId, invoiceId, externalId, postedAt: new Date() } });
      await tx.invoice.update({ where: { id: invoiceId }, data: { ...change, status: "POSTED" } });
      await recordAudit(tx, { ...audit, action: "posting.completed", summary: `Posted to accounting as ${externalId}`, data: { externalId } });
      return;
    }
    case "rejected":
      // A final no: nothing was saved, so the invoice goes back to review and may change.
      await tx.posting.delete({ where: { id } });
      await tx.invoice.update({ where: { id: invoiceId }, data: { ...change, status: "IN_REVIEW" } });
      await recordAudit(tx, { ...audit, action: "posting.returned", summary: `Accounting refused the bill: ${result.reason}`, data: {} });
      return;
    case "unconfirmed":
      await tx.invoice.update({ where: { id: invoiceId }, data: { ...change, status: "POST_FAILED" } });
      await recordAudit(tx, {
        ...audit,
        action: "posting.failed",
        summary: "Accounting did not confirm the bill. The entry is frozen until it is posted again",
        data: {},
      });
  }
}

function billFrom(row: InvoiceRow, entry: Entry) {
  const { lines } = extractionSchema.parse(row.extraction);
  const pairs = linePairSchema.array().parse(row.linePairs ?? []);
  return {
    supplierId: entry.supplierId,
    invoiceNumber: entry.invoiceNumber,
    normalizedNumber: normalizeInvoiceNumber(entry.invoiceNumber),
    invoiceDate: new Date(entry.invoiceDate),
    currency: entry.currency,
    grossMinor: entry.grossMinor,
    orderNumber: row.orderNumber,
    orderLines: pairs.flatMap(({ invoiceLine, orderLine }) => {
      const quantity = lines[invoiceLine - 1]?.quantity;
      return orderLine !== null && quantity ? [{ lineNo: orderLine, quantity }] : [];
    }),
  };
}
