import { z } from "zod";
import type { Step } from "@/contracts/invoice";
import { formatDate, formatMoney } from "@/domain/format";
import { extractionSchema, HEADER_FIELDS, proposalSchema, currencySchema, type Extraction } from "@/domain/types";
import { toMinor } from "@/domain/decimal";
import type { Place } from "./places";

/** What a tool does, said while it is still running. */
export const DOING: Record<string, string> = {
  open_invoice: "Opening the invoice",
  record_invoice: "Reading every field on the page",
  find_supplier: "Searching the supplier file",
  find_purchase_orders: "Looking for the purchase order",
  find_goods_receipts: "Looking for what was received",
  check_duplicates: "Checking whether it was invoiced before",
  check_supplier: "Comparing with the supplier record",
  match_lines: "Matching lines with the order and the delivery",
  submit_proposal: "Proposing what to do",
};

export interface StepSummary {
  title: string;
  result: string;
  /** Something was found that a person should know about. */
  isProblem: boolean;
}

const differences = z.array(z.object({ title: z.string() }));
const titles = (list: z.infer<typeof differences>) => list.map(({ title }) => title).join(". ");
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

type Describe = (step: Step) => StepSummary;

const DESCRIBE: Record<string, Describe> = {
  open_invoice: ({ output }) => {
    const { width, height } = z.object({ width: z.number(), height: z.number() }).parse(output);
    return { title: "Opened the invoice", result: `One page, ${width} by ${height} pixels`, isProblem: false };
  },
  record_invoice: ({ input, output }) => {
    const { header, lines } = extractionSchema.parse(input);
    const { problems } = z.object({ problems: z.array(z.unknown()) }).parse(output);
    const fields = HEADER_FIELDS.filter((field) => header[field].value !== null).length;
    const sums = problems.length === 0 ? "Every sum agrees" : `${plural(problems.length, "sum does", "sums do")} not agree`;
    return { title: `Read ${plural(fields, "field")} and ${plural(lines.length, "line")}`, result: sums, isProblem: problems.length > 0 };
  },
  find_supplier: ({ input, output }) => {
    const { suppliers } = z.object({ suppliers: z.array(z.object({ id: z.string(), name: z.string() })) }).parse(output);
    const found = suppliers.map(({ id, name }) => `${name} (${id})`).join(", ");
    return { title: `Searched the supplier file for “${String(input.query)}”`, result: found || "Nothing found", isProblem: suppliers.length === 0 };
  },
  find_purchase_orders: ({ input, output }) => {
    const order = z.object({ number: z.string(), orderedOn: z.string(), requester: z.string() });
    const { orders } = z.object({ orders: z.array(order) }).parse(output);
    return {
      title: input.orderNumber ? `Looked up order ${String(input.orderNumber)}` : "Listed this supplier’s orders",
      result: orders.map(({ number, orderedOn, requester }) => `${number}, ordered ${formatDate(orderedOn)} by ${requester}`).join(". ") || "None found",
      isProblem: orders.length === 0,
    };
  },
  find_goods_receipts: ({ input, output }) => {
    const receipt = z.object({ number: z.string(), receivedOn: z.string(), receivedBy: z.string() });
    const { receipts } = z.object({ receipts: z.array(receipt) }).parse(output);
    return {
      title: `Looked up deliveries for ${String(input.orderNumber)}`,
      result: receipts.map(({ number, receivedOn, receivedBy }) => `${number}, ${formatDate(receivedOn)}, received by ${receivedBy}`).join(". ") || "Nothing received",
      isProblem: receipts.length === 0,
    };
  },
  check_duplicates: ({ output }) => {
    const bill = z.object({ invoiceNumber: z.string(), invoiceDate: z.string(), currency: currencySchema, grossTotal: z.string() });
    const { duplicate, comparedWith } = z.object({ duplicate: bill.nullable(), comparedWith: z.number() }).parse(output);
    const title = "Checked for duplicates";
    if (!duplicate) {
      const result = comparedWith === 0 ? "Nothing recorded from this supplier yet" : `None among ${plural(comparedWith, "earlier bill")} from this supplier`;
      return { title, result, isProblem: false };
    }
    const amount = formatMoney(toMinor(duplicate.grossTotal), duplicate.currency);
    return { title, result: `${duplicate.invoiceNumber} for ${amount} was recorded on ${formatDate(duplicate.invoiceDate)}`, isProblem: true };
  },
  check_supplier: ({ output }) => {
    const { supplier, differences: found } = z.object({ supplier: z.string(), differences }).parse(output);
    return {
      title: "Compared with the supplier record",
      result: found.length === 0 ? `VAT number and bank account match ${supplier}` : titles(found),
      isProblem: found.length > 0,
    };
  },
  match_lines: ({ input, output }) => {
    const { differences: found, lines } = z.object({ differences, lines: z.array(z.unknown()) }).parse(output);
    return {
      title: `Matched ${plural(lines.length, "line")} with ${String(input.orderNumber)}`,
      result: found.length === 0 ? "Prices and quantities agree" : titles(found),
      isProblem: found.length > 0,
    };
  },
  submit_proposal: ({ input }) => {
    const { decision, headline } = proposalSchema.parse(input);
    return { title: `Proposed to ${decision}`, result: headline, isProblem: false };
  },
};

export function describeStep(step: Step): StepSummary {
  const doing = DOING[step.tool] ?? step.tool;
  if (step.outcome !== "ok") {
    const verb = step.outcome === "refused" ? "Refused" : "Failed";
    return { title: `${verb}: ${doing.charAt(0).toLowerCase()}${doing.slice(1)}`, result: String(step.output.message ?? ""), isProblem: true };
  }
  try {
    return DESCRIBE[step.tool]?.(step) ?? { title: doing, result: "", isProblem: false };
  } catch {
    // An older run whose tools answered in another shape. The raw data is still shown.
    return { title: doing, result: "", isProblem: false };
  }
}

const LOOKS_AT: Record<string, Place[]> = {
  find_supplier: ["supplierName"],
  find_purchase_orders: ["orderNumber"],
  find_goods_receipts: ["orderNumber"],
  check_supplier: ["supplierVatNumber", "bankAccount"],
  check_duplicates: ["invoiceNumber", "invoiceDate", "grossTotal"],
};

/** The places on the page a step was about. */
export function placesOfStep(tool: string, extraction: Extraction | null): Place[] {
  if (tool === "match_lines") return extraction?.lines.map((_, index) => `line-${index + 1}`) ?? [];
  return LOOKS_AT[tool] ?? [];
}

/** What the agent has read so far, from the steps alone. The last successful reading counts. */
export function extractionFrom(steps: Step[]): Extraction | null {
  const reading = steps.findLast(({ tool, outcome }) => tool === "record_invoice" && outcome === "ok");
  return reading ? extractionSchema.parse(reading.input) : null;
}
