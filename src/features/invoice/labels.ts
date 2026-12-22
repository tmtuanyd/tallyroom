import type { HeaderField } from "@/domain/types";
import type { AuditEvent } from "@/contracts/invoice";

export const FIELD_LABELS: Record<HeaderField, string> = {
  supplierName: "Supplier",
  supplierVatNumber: "VAT number",
  invoiceNumber: "Invoice number",
  invoiceDate: "Invoice date",
  dueDate: "Due date",
  orderNumber: "Purchase order",
  currency: "Currency",
  bankAccount: "Pay to account",
  netTotal: "Net total",
  taxTotal: "VAT",
  grossTotal: "Total to pay",
};

export const FIGURE_LABELS = { quantity: "Quantity", unitPrice: "Unit price", amount: "Amount", taxRate: "VAT %" } as const;

/** "line-2.quantity" as a person would say it. */
export function describeField(name: string): string {
  const match = /^line-(\d+)\.(\w+)$/.exec(name);
  if (match) return `${FIGURE_LABELS[match[2] as keyof typeof FIGURE_LABELS]}, line ${match[1]}`;
  return FIELD_LABELS[name as HeaderField];
}

export const ACTOR_KINDS: Record<AuditEvent["actorKind"], string> = { person: "Person", agent: "Agent", system: "System" };
