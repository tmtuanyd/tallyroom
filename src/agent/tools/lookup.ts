import { z } from "zod";
import { fromMinor, toMinor } from "@/domain/decimal";
import { findDuplicate } from "@/domain/duplicates";
import { maskAccount } from "@/domain/format";
import { currencySchema, decimalSchema, isoDateSchema, type PurchaseOrder, type Supplier } from "@/domain/types";
import type { ApRecords } from "../records";
import { defineTool, ToolError, type Tool } from "./tool";

/**
 * Read-only questions about company records. The agent uses these, and the MCP
 * server publishes exactly this list to outside clients.
 */
export const LOOKUP_TOOLS: Tool<ApRecords>[] = [
  defineTool({
    name: "find_supplier",
    title: "Find supplier",
    description:
      "Search the supplier master file by name or VAT number. Returns supplier details. Bank accounts are masked.",
    input: z.object({ query: z.string().min(2).max(120) }),
    async run({ query }, records) {
      const suppliers = await records.searchSuppliers(query);
      return { data: { suppliers: suppliers.map(describeSupplier) } };
    },
  }),
  defineTool({
    name: "find_purchase_orders",
    title: "Find purchase orders",
    description:
      "Get a purchase order by number, or list a supplier's orders when the invoice quotes no number. Give exactly one of the two, and null for the other.",
    input: z.object({ orderNumber: z.string().max(40).nullable(), supplierId: z.string().max(20).nullable() }),
    async run({ orderNumber, supplierId }, records) {
      if (orderNumber !== null && supplierId === null) {
        const order = await records.order(orderNumber);
        return { data: { orders: order ? [describeOrder(order)] : [] } };
      }
      if (supplierId !== null && orderNumber === null) {
        return { data: { orders: (await records.ordersFor(supplierId)).map(describeOrder) } };
      }
      throw new ToolError("Give either orderNumber or supplierId, and null for the other.");
    },
  }),
  defineTool({
    name: "find_goods_receipts",
    title: "Find goods receipts",
    description: "List what the hotels recorded as received against a purchase order. Lines refer to order line numbers.",
    input: z.object({ orderNumber: z.string().min(1).max(40) }),
    async run({ orderNumber }, records) {
      return { data: { orderNumber, receipts: await records.receiptsFor(orderNumber) } };
    },
  }),
  defineTool({
    name: "check_duplicates",
    title: "Check for duplicates",
    description:
      "Compare an invoice with everything already recorded for the supplier. Ignores spaces and punctuation in invoice numbers, and also reports a recent invoice for the same amount.",
    input: z.object({
      supplierId: z.string().max(20),
      invoiceNumber: z.string().min(1).max(40),
      invoiceDate: isoDateSchema.nullable(),
      currency: currencySchema,
      grossTotal: decimalSchema,
    }),
    async run({ supplierId, grossTotal, ...candidate }, records) {
      const bills = await records.billsFrom(supplierId);
      const match = findDuplicate({ ...candidate, grossMinor: toMinor(grossTotal) }, bills);
      if (!match) return { data: { duplicate: null, comparedWith: bills.length } };
      const { invoiceNumber, invoiceDate, currency, grossMinor } = match.bill;
      const duplicate = { certainty: match.certainty, invoiceNumber, invoiceDate, currency, grossTotal: fromMinor(grossMinor) };
      return { data: { duplicate, comparedWith: bills.length } };
    },
  }),
];

function describeSupplier({ bankAccount, ...supplier }: Supplier) {
  return { ...supplier, bankAccount: maskAccount(bankAccount) };
}

function describeOrder({ lines, ...order }: PurchaseOrder) {
  return { ...order, lines: lines.map(({ accountCode: _, ...line }) => line) };
}
