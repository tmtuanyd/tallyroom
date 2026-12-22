import { z } from "zod";
import { isDecimal } from "./decimal";

/**
 * The shapes the whole app agrees on. They are Zod schemas because the same
 * definitions validate model output, stored JSON and API responses.
 */

export const CURRENCIES = ["GBP", "EUR", "USD"] as const;
export const currencySchema = z.enum(CURRENCIES);
export type Currency = z.infer<typeof currencySchema>;

/** The company keeps its books in sterling. */
export const BASE_CURRENCY = "GBP" satisfies Currency;

export const decimalSchema = z.string().refine(isDecimal, "Use a plain decimal such as 1248.60");
export const isoDateSchema = z.iso.date();

/** Pixels on the page image: left, top, right, bottom. */
export const boxSchema = z.array(z.number().int().min(0).max(4000)).length(4);
export type Box = z.infer<typeof boxSchema>;

const confidenceSchema = z.enum(["high", "low"]);

function fieldSchema<T extends z.ZodType>(value: T) {
  return z.object({ value: value.nullable(), box: boxSchema.nullable(), confidence: confidenceSchema });
}

export const headerSchema = z.object({
  supplierName: fieldSchema(z.string().max(120)),
  supplierVatNumber: fieldSchema(z.string().max(30)),
  invoiceNumber: fieldSchema(z.string().max(40)),
  invoiceDate: fieldSchema(isoDateSchema),
  dueDate: fieldSchema(isoDateSchema),
  orderNumber: fieldSchema(z.string().max(40)),
  currency: fieldSchema(currencySchema),
  bankAccount: fieldSchema(z.string().max(60)),
  netTotal: fieldSchema(decimalSchema),
  taxTotal: fieldSchema(decimalSchema),
  grossTotal: fieldSchema(decimalSchema),
});
export type InvoiceHeader = z.infer<typeof headerSchema>;
export type HeaderField = keyof InvoiceHeader;
export const HEADER_FIELDS = Object.keys(headerSchema.shape) as HeaderField[];

export const invoiceLineSchema = z.object({
  description: z.string().max(200),
  quantity: decimalSchema,
  unitPrice: decimalSchema,
  amount: decimalSchema,
  taxRate: decimalSchema,
  box: boxSchema,
  confidence: confidenceSchema,
});
export type InvoiceLine = z.infer<typeof invoiceLineSchema>;

export const extractionSchema = z.object({
  header: headerSchema,
  lines: z.array(invoiceLineSchema).min(1).max(40),
  /** Text on the document that tries to steer whoever, or whatever, processes it. */
  embeddedInstructions: z.array(z.object({ text: z.string().max(600), box: boxSchema })).max(5),
});
export type Extraction = z.infer<typeof extractionSchema>;

export interface Supplier {
  id: string;
  name: string;
  vatNumber: string;
  country: string;
  currency: Currency;
  bankAccount: string;
  phone: string;
  email: string;
}

export interface OrderLine {
  lineNo: number;
  description: string;
  unit: string;
  quantity: string;
  unitPrice: string;
  accountCode: string;
}

export interface PurchaseOrder {
  number: string;
  supplierId: string;
  currency: Currency;
  orderedOn: string;
  requester: string;
  lines: OrderLine[];
}

export const orderQuantitySchema = z.object({ lineNo: z.number().int(), quantity: decimalSchema });
export type OrderQuantity = z.infer<typeof orderQuantitySchema>;

export interface GoodsReceipt {
  number: string;
  orderNumber: string;
  receivedOn: string;
  receivedBy: string;
  lines: OrderQuantity[];
}

/** An invoice that is already in accounts payable. */
export interface Bill {
  supplierId: string;
  invoiceNumber: string;
  invoiceDate: string;
  currency: Currency;
  grossMinor: number;
  orderNumber: string | null;
  orderLines: OrderQuantity[];
  /** The invoice this app posted it from; null for older history. */
  invoiceId: string | null;
}

export const linePairSchema = z.object({
  /** Position on the invoice, starting at 1. */
  invoiceLine: z.number().int().min(1),
  /** Line number on the purchase order, or null when nothing on it corresponds. */
  orderLine: z.number().int().min(1).nullable(),
});
export type LinePair = z.infer<typeof linePairSchema>;

export const DECISIONS = ["approve", "hold", "reject"] as const;
export const proposalSchema = z.object({
  decision: z.enum(DECISIONS),
  headline: z.string().min(1).max(110),
  explanation: z.string().min(1).max(900),
  /** Suggested accounts, only for lines without a purchase order line. */
  accounts: z.array(z.object({ invoiceLine: z.number().int().min(1), accountCode: z.string() })),
  supplierMessage: z.object({ subject: z.string().min(1).max(150), body: z.string().min(1).max(2000) }).nullable(),
});
export type Proposal = z.infer<typeof proposalSchema>;

/** Everything known about one invoice, before any rule has been applied. */
export interface InvoiceFacts {
  invoiceId: string;
  extraction: Extraction;
  supplier: Supplier | null;
  order: PurchaseOrder | null;
  receipts: GoodsReceipt[];
  pairs: LinePair[];
  /** Bills already recorded for this supplier. */
  bills: Bill[];
}

export const ROLES = ["clerk", "manager", "controller"] as const;
export type Role = (typeof ROLES)[number];

const clearanceRuleSchema = z.discriminatedUnion("kind", [
  /** Correct the reading, or ask the supplier for a new invoice. */
  z.object({ kind: z.literal("correct") }),
  z.object({ kind: z.literal("accept"), role: z.enum(ROLES) }),
  z.object({ kind: z.literal("verify_bank"), role: z.enum(ROLES) }),
  z.object({ kind: z.literal("never") }),
]);

export const FINDING_CODES = [
  "FIELD_MISSING",
  "LINE_ARITHMETIC",
  "NET_TOTAL",
  "TAX_TOTAL",
  "GROSS_TOTAL",
  "TAX_RATE",
  "SUPPLIER_UNKNOWN",
  "SUPPLIER_MISMATCH",
  "BANK_CHANGED",
  "DUPLICATE",
  "POSSIBLE_DUPLICATE",
  "ORDER_MISSING",
  "CURRENCY_MISMATCH",
  "PRICE_ABOVE_ORDER",
  "QUANTITY_ABOVE_RECEIVED",
  "LINE_NOT_ORDERED",
  "EMBEDDED_INSTRUCTIONS",
] as const;
export type FindingCode = (typeof FINDING_CODES)[number];

export const findingSchema = z.object({
  /** Stable within an invoice: the code, plus the line it concerns. */
  key: z.string(),
  code: z.enum(FINDING_CODES),
  title: z.string(),
  detail: z.string(),
  /** Changes whenever the facts behind the finding change. */
  fingerprint: z.string(),
  line: z.number().int().nullable(),
  fields: z.array(z.enum(HEADER_FIELDS as [HeaderField, ...HeaderField[]])),
  /** Money in question, in the invoice's currency. */
  atStakeMinor: z.number().int().nullable(),
  rule: clearanceRuleSchema,
});
export type Finding = z.infer<typeof findingSchema>;

export const lineComparisonSchema = z.object({
  line: z.number().int(),
  description: z.string(),
  unit: z.string().nullable(),
  orderLine: z.number().int().nullable(),
  billedQuantity: z.string(),
  billedPrice: z.string(),
  orderedQuantity: z.string().nullable(),
  orderedPrice: z.string().nullable(),
  /** Received so far, less anything an earlier invoice already billed. */
  receivedQuantity: z.string().nullable(),
  overpricedMinor: z.number().int(),
  unreceivedMinor: z.number().int(),
});
export type LineComparison = z.infer<typeof lineComparisonSchema>;

export const entryLineSchema = z.object({
  accountCode: z.string(),
  accountName: z.string(),
  debitMinor: z.number().int(),
  creditMinor: z.number().int(),
});
export const entrySchema = z.object({
  supplierId: z.string(),
  invoiceNumber: z.string(),
  invoiceDate: isoDateSchema,
  dueDate: isoDateSchema.nullable(),
  currency: currencySchema,
  grossMinor: z.number().int(),
  /** Sterling per unit of the invoice's currency; "1" for sterling. */
  rate: z.string(),
  baseGrossMinor: z.number().int(),
  lines: z.array(entryLineSchema),
});
export type Entry = z.infer<typeof entrySchema>;
