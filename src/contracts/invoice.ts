import { z } from "zod";
import { PERSON_IDS } from "@/domain/people";
import {
  currencySchema,
  entrySchema,
  extractionSchema,
  findingSchema,
  HEADER_FIELDS,
  lineComparisonSchema,
  proposalSchema,
  ROLES,
} from "@/domain/types";
import { runMetricsSchema } from "@/agent/usage";
import { defineContract } from "./contract";

export const INVOICE_STATUSES = [
  "NEW",
  "READING",
  "IN_REVIEW",
  "AWAITING_SUPPLIER",
  "POSTING",
  "POST_FAILED",
  "POSTED",
  "REJECTED",
] as const;
export const invoiceStatusSchema = z.enum(INVOICE_STATUSES);

export const stepSchema = z.object({
  index: z.number().int(),
  tool: z.string(),
  input: z.record(z.string(), z.unknown()),
  output: z.record(z.string(), z.unknown()),
  outcome: z.enum(["ok", "error", "refused"]),
  durationMs: z.number().int(),
});
export type Step = z.infer<typeof stepSchema>;

export const runSchema = z.object({
  id: z.string(),
  mode: z.enum(["live", "recorded"]),
  model: z.string(),
  status: z.enum(["running", "finished", "failed"]),
  startedAt: z.iso.datetime(),
  metrics: runMetricsSchema.nullable(),
  error: z.string().nullable(),
  steps: z.array(stepSchema),
});
export type Run = z.infer<typeof runSchema>;

/** One line of the newline-delimited stream a run answers with. */
export const runEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started"), run: runSchema, notice: z.string().nullable() }),
  z.object({ type: z.literal("step_started"), index: z.number().int(), tool: z.string() }),
  z.object({ type: z.literal("step_finished"), step: stepSchema }),
  z.object({ type: z.literal("finished") }),
  z.object({ type: z.literal("failed"), message: z.string() }),
]);
export type RunEvent = z.infer<typeof runEventSchema>;

/** Header fields and line figures a person may correct. The rest identifies records the agent linked. */
export const CORRECTABLE_FIELDS = HEADER_FIELDS.filter((field) => field !== "supplierName" && field !== "orderNumber");
export const LINE_FIGURES = ["quantity", "unitPrice", "amount", "taxRate"] as const;
export const correctionTargetSchema = z.union([
  z.object({ header: z.enum(HEADER_FIELDS as [string, ...string[]]) }),
  z.object({ line: z.number().int().min(1).max(40), figure: z.enum(LINE_FIGURES) }),
]);
export type CorrectionTarget = z.infer<typeof correctionTargetSchema>;

/** A stable name for a correctable value, such as "netTotal" or "line-2.quantity". */
export function targetName(target: CorrectionTarget): string {
  return "header" in target ? target.header : `line-${target.line}.${target.figure}`;
}

export const correctionSchema = z.object({
  field: z.string(),
  from: z.string().nullable(),
  to: z.string(),
  actorId: z.string(),
  at: z.iso.datetime(),
});

export const verdictSchema = z.discriminatedUnion("allowed", [
  z.object({ allowed: z.literal(true) }),
  z.object({ allowed: z.literal(false), reason: z.string() }),
]);

export const reviewFindingSchema = findingSchema.extend({
  clearance: z.object({ actorName: z.string(), note: z.string(), at: z.iso.datetime() }).nullable(),
  mayClear: verdictSchema,
});
export type ReviewFinding = z.infer<typeof reviewFindingSchema>;

export const postingSchema = z.object({
  idempotencyKey: z.string(),
  approvedBy: z.string(),
  approvedAt: z.iso.datetime(),
  externalId: z.string().nullable(),
  attempts: z.array(
    z.object({ number: z.number().int(), outcome: z.string(), detail: z.string(), durationMs: z.number().int() }),
  ),
});

export const auditEventSchema = z.object({
  id: z.string(),
  invoiceId: z.string().nullable(),
  actorKind: z.enum(["person", "agent", "system"]),
  actorName: z.string(),
  action: z.string(),
  summary: z.string(),
  at: z.iso.datetime(),
});
export type AuditEvent = z.infer<typeof auditEventSchema>;

export const invoiceDetailSchema = z.object({
  id: z.uuid(),
  version: z.number().int(),
  status: invoiceStatusSchema,
  receivedAt: z.iso.datetime(),
  sender: z.string(),
  document: z.object({ original: z.string(), page: z.string(), width: z.number(), height: z.number() }),
  supplier: z.object({ id: z.string(), name: z.string(), email: z.string(), phone: z.string() }).nullable(),
  order: z.object({ number: z.string(), currency: currencySchema, orderedOn: z.string(), requester: z.string() }).nullable(),
  receipts: z.array(z.object({ number: z.string(), receivedOn: z.string(), receivedBy: z.string() })),
  extraction: extractionSchema.nullable(),
  corrections: z.array(correctionSchema),
  proposal: proposalSchema.nullable(),
  findings: z.array(reviewFindingSchema),
  comparisons: z.array(lineComparisonSchema),
  entry: entrySchema.nullable(),
  neededRole: z.enum(ROLES).nullable(),
  mayPost: verdictSchema,
  run: runSchema.nullable(),
  posting: postingSchema.nullable(),
  messages: z.array(
    z.object({ id: z.string(), recipient: z.string(), subject: z.string(), body: z.string(), approvedBy: z.string(), sentAt: z.iso.datetime() }),
  ),
  history: z.array(auditEventSchema),
});
export type InvoiceDetail = z.infer<typeof invoiceDetailSchema>;

const invoiceParams = z.object({ id: z.uuid() });
/** Changes state which version they were based on, so nobody overwrites what they have not seen. */
const based = { version: z.number().int().min(1) };

export const getInvoice = defineContract({
  method: "GET",
  path: "/api/invoices/{id}",
  summary: "Everything known about one invoice, with what the current person may do",
  params: invoiceParams,
  input: z.object({}),
  output: invoiceDetailSchema,
  errors: ["not_found"],
});

export const correctField = defineContract({
  method: "PATCH",
  path: "/api/invoices/{id}/fields",
  summary: "Correct one value the agent read. All checks run again",
  params: invoiceParams,
  input: z.object({ ...based, target: correctionTargetSchema, value: z.string().trim().min(1).max(60) }),
  output: invoiceDetailSchema,
  errors: ["invalid_request", "not_found", "conflict"],
});

export const clearFinding = defineContract({
  method: "POST",
  path: "/api/invoices/{id}/clearances",
  summary: "Accept a finding, or confirm a new bank account, with a reason",
  params: invoiceParams,
  input: z.object({
    ...based,
    findingKey: z.string().max(80),
    fingerprint: z.string().max(4000),
    note: z.string().trim().min(10, "Say why, in at least 10 characters").max(500),
  }),
  output: invoiceDetailSchema,
  errors: ["invalid_request", "forbidden", "not_found", "conflict"],
});

export const postInvoice = defineContract({
  method: "POST",
  path: "/api/invoices/{id}/posting",
  summary: "Approve the entry and post it to the accounting system. Safe to repeat",
  params: invoiceParams,
  input: z.object(based),
  output: invoiceDetailSchema,
  errors: ["forbidden", "not_found", "conflict"],
});

export const rejectInvoice = defineContract({
  method: "POST",
  path: "/api/invoices/{id}/rejection",
  summary: "Reject the invoice. It can no longer be posted",
  params: invoiceParams,
  input: z.object({ ...based, reason: z.string().trim().min(5, "Give a reason").max(500) }),
  output: invoiceDetailSchema,
  errors: ["invalid_request", "not_found", "conflict"],
});

export const messageSupplier = defineContract({
  method: "POST",
  path: "/api/invoices/{id}/messages",
  summary: "Approve a message to the supplier's address on file. The demo stores it and sends nothing",
  params: invoiceParams,
  input: z.object({ ...based, subject: z.string().trim().min(1).max(150), body: z.string().trim().min(1).max(2000) }),
  output: invoiceDetailSchema,
  errors: ["invalid_request", "not_found", "conflict"],
});

export const startRun = defineContract({
  method: "POST",
  path: "/api/invoices/{id}/runs",
  summary: "Let the agent read the invoice. Answers with one JSON event per line",
  params: invoiceParams,
  input: z.object({}),
  output: runEventSchema,
  errors: ["not_found", "conflict", "rate_limited"],
});

export const personIdSchema = z.enum(PERSON_IDS);
