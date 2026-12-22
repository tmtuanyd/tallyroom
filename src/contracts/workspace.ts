import { z } from "zod";
import { boxSchema, currencySchema, DECISIONS, ROLES } from "@/domain/types";
import { defineContract, noInput, noParams } from "./contract";
import { auditEventSchema, invoiceStatusSchema, personIdSchema, type InvoiceDetail } from "./invoice";

export const ACCOUNTING_MODES = ["healthy", "timeout_after_save", "rate_limited", "unavailable"] as const;
export const accountingModeSchema = z.enum(ACCOUNTING_MODES);
export type AccountingMode = z.infer<typeof accountingModeSchema>;

/** How the inbox is divided, in the order it is worked through. */
export const INBOX_GROUPS: { title: string; statuses: InvoiceDetail["status"][] }[] = [
  { title: "Not read yet", statuses: ["NEW", "READING"] },
  { title: "Needs a decision", statuses: ["IN_REVIEW", "POST_FAILED", "POSTING"] },
  { title: "Waiting for the supplier", statuses: ["AWAITING_SUPPLIER"] },
  { title: "Done", statuses: ["POSTED", "REJECTED"] },
];

/** How one of the three documents stands: found and in agreement, found but different, or not found. */
export const documentStateSchema = z.enum(["agrees", "differs", "missing"]);

export const inboxItemSchema = z.object({
  id: z.uuid(),
  status: invoiceStatusSchema,
  receivedAt: z.iso.datetime(),
  sender: z.string(),
  page: z.string(),
  thumbnail: z.string(),
  supplierName: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  grossMinor: z.number().int().nullable(),
  currency: currencySchema.nullable(),
  decision: z.enum(DECISIONS).nullable(),
  headline: z.string().nullable(),
  explanation: z.string().nullable(),
  documents: z.object({ order: documentStateSchema, receipt: documentStateSchema }).nullable(),
  openFindings: z.number().int(),
  neededRole: z.enum(ROLES).nullable(),
  /** Where on the page the problem is. */
  highlights: z.array(boxSchema),
});
export type InboxItem = z.infer<typeof inboxItemSchema>;

const sessionSchema = z.object({ personId: personIdSchema, accountingMode: accountingModeSchema });

export const updateSession = defineContract({
  method: "PATCH",
  path: "/api/session",
  summary: "Choose who you act as, and how the mock accounting system behaves",
  params: noParams,
  input: sessionSchema.partial(),
  output: sessionSchema,
  errors: ["invalid_request"],
});

export const resetWorkspace = defineContract({
  method: "POST",
  path: "/api/session/reset",
  summary: "Throw away this copy of the sample data and start again",
  params: noParams,
  input: noInput,
  output: z.object({ reset: z.literal(true) }),
  errors: ["rate_limited"],
});

export const listAudit = defineContract({
  method: "GET",
  path: "/api/audit",
  summary: "The audit log, newest first",
  params: noParams,
  input: z.object({ cursor: z.string().regex(/^\d{1,18}$/).optional() }),
  output: z.object({ events: z.array(auditEventSchema), nextCursor: z.string().nullable() }),
  errors: ["invalid_request"],
});

export const exportLedger = defineContract({
  method: "GET",
  path: "/api/ledger/export",
  summary: "Journal lines of every bill posted from this workspace, as CSV",
  params: noParams,
  input: noInput,
  output: z.string(),
  errors: [],
});
