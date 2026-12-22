import "server-only";
import type { z } from "zod";
import {
  targetName,
  type clearFinding,
  type correctField,
  type CorrectionTarget,
  type messageSupplier,
  type rejectInvoice,
} from "@/contracts/invoice";
import { isOpenForReview, mayClear } from "@/domain/approval";
import { extractionSchema, headerSchema, invoiceLineSchema, type Extraction } from "@/domain/types";
import type { Prisma } from "@/generated/prisma/client";
import { recordAudit } from "./audit";
import { db, type Db } from "./db";
import { AppError } from "./errors";
import { assessInvoice, lockInvoice, type InvoiceRow } from "./invoices";
import { WorkspaceRecords } from "./records";
import type { Workspace } from "./workspace";

type Input<C extends { input: z.ZodType }> = z.infer<C["input"]>;
const json = (value: unknown) => value as Prisma.InputJsonValue;

export async function correct(workspace: Workspace, invoiceId: string, { version, target, value }: Input<typeof correctField>) {
  await changeInvoice(workspace, invoiceId, version, async (tx, row) => {
    const extraction = extractionSchema.parse(row.extraction);
    const { corrected, from } = withCorrection(extraction, target, value);
    if (from === value) return;
    const field = targetName(target);
    await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        extraction: json(corrected),
        corrections: json([
          ...(row.corrections as Prisma.JsonArray),
          { field, from, to: value, actorId: workspace.actor.id, at: new Date().toISOString() },
        ]),
      },
    });
    await recordAudit(tx, {
      workspaceId: workspace.id,
      invoiceId,
      actor: { kind: "person", id: workspace.actor.id },
      action: "field.corrected",
      summary: `Corrected ${field} from ${from ?? "nothing"} to ${value}`,
      data: { field, from, to: value },
    });
  });
}

export async function clear(workspace: Workspace, invoiceId: string, input: Input<typeof clearFinding>) {
  await changeInvoice(workspace, invoiceId, input.version, async (tx, row) => {
    const assessed = await assessInvoice(row, new WorkspaceRecords(tx, workspace.id));
    const finding = assessed?.open.find(({ key, fingerprint }) => key === input.findingKey && fingerprint === input.fingerprint);
    if (!finding) throw new AppError("conflict", "This finding is no longer open. Check the new state.");
    const verdict = mayClear(workspace.actor, finding, row.status);
    if (!verdict.allowed) throw new AppError("forbidden", verdict.reason);
    await tx.clearance.create({
      data: { invoiceId, findingKey: finding.key, fingerprint: finding.fingerprint, actorId: workspace.actor.id, note: input.note },
    });
    const isBank = finding.rule.kind === "verify_bank";
    await recordAudit(tx, {
      workspaceId: workspace.id,
      invoiceId,
      actor: { kind: "person", id: workspace.actor.id },
      action: isBank ? "bank.verified" : "finding.accepted",
      summary: `${isBank ? "Confirmed the new bank account" : `Accepted: ${finding.title}`}. Reason: ${input.note}`,
      data: { finding: finding.key, facts: finding.fingerprint, note: input.note },
    });
  });
}

export async function reject(workspace: Workspace, invoiceId: string, { version, reason }: Input<typeof rejectInvoice>) {
  await changeInvoice(workspace, invoiceId, version, async (tx) => {
    await tx.invoice.update({ where: { id: invoiceId }, data: { status: "REJECTED", statusChangedAt: new Date() } });
    await recordAudit(tx, {
      workspaceId: workspace.id,
      invoiceId,
      actor: { kind: "person", id: workspace.actor.id },
      action: "invoice.rejected",
      summary: `Rejected the invoice. Reason: ${reason}`,
      data: { reason },
    });
  });
}

export async function message(workspace: Workspace, invoiceId: string, { version, subject, body }: Input<typeof messageSupplier>) {
  await changeInvoice(workspace, invoiceId, version, async (tx, row) => {
    const supplier = row.supplierId ? await new WorkspaceRecords(tx, workspace.id).supplier(row.supplierId) : null;
    if (!supplier) throw new AppError("conflict", "There is no supplier on file to write to.");
    // Always the address on file. One printed on the invoice could belong to anybody.
    await tx.supplierMessage.create({ data: { invoiceId, recipient: supplier.email, subject, body, approvedBy: workspace.actor.id } });
    await tx.invoice.update({ where: { id: invoiceId }, data: { status: "AWAITING_SUPPLIER", statusChangedAt: new Date() } });
    await recordAudit(tx, {
      workspaceId: workspace.id,
      invoiceId,
      actor: { kind: "person", id: workspace.actor.id },
      action: "message.approved",
      summary: `Approved a message to ${supplier.email}: ${subject}`,
      data: { recipient: supplier.email, subject, body },
    });
  });
}

/** Locks the invoice, checks the caller saw its latest version, and raises that version with the change. */
async function changeInvoice(
  { id: workspaceId }: Workspace,
  invoiceId: string,
  version: number,
  change: (tx: Db, row: InvoiceRow) => Promise<void>,
): Promise<void> {
  await db().$transaction(async (tx) => {
    const row = await lockInvoice(tx, workspaceId, invoiceId, version);
    if (!isOpenForReview(row.status)) throw new AppError("conflict", "This invoice is not open for review.");
    await change(tx, row);
    await tx.invoice.update({ where: { id: invoiceId }, data: { version: { increment: 1 } } });
  });
}

function withCorrection(extraction: Extraction, target: CorrectionTarget, value: string): { corrected: Extraction; from: string | null } {
  if ("line" in target) {
    const { line, figure } = target;
    const current = extraction.lines[line - 1];
    if (!current) throw new AppError("invalid_request", `There is no line ${line}.`);
    checkValue(invoiceLineSchema.shape[figure].safeParse(value));
    const lines = extraction.lines.map((entry) => (entry === current ? { ...entry, [figure]: value, confidence: "high" as const } : entry));
    return { corrected: { ...extraction, lines }, from: current[figure] };
  }
  const field = target.header;
  checkValue(headerSchema.shape[field].shape.value.safeParse(value));
  const current = extraction.header[field];
  const header = { ...extraction.header, [field]: { ...current, value, confidence: "high" } };
  return { corrected: extractionSchema.parse({ ...extraction, header }), from: current.value };
}

function checkValue(result: { success: true } | { success: false; error: z.ZodError }): void {
  if (!result.success) throw new AppError("invalid_request", result.error.issues[0]?.message ?? "This value does not fit the field.");
}
