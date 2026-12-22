import { z } from "zod";
import { checkArithmetic, type ArithmeticProblem } from "@/domain/arithmetic";
import { fromMinor } from "@/domain/decimal";
import { isExpenseAccount } from "@/domain/policy";
import { extractionSchema, linePairSchema, proposalSchema, type Finding, type FindingCode } from "@/domain/types";
import type { AgentSession } from "../session";
import { defineTool, ToolError, ToolRefusal, type Tool } from "./tool";

const SUPPLIER_FINDINGS: FindingCode[] = ["SUPPLIER_MISMATCH", "BANK_CHANGED"];
const MATCH_FINDINGS: FindingCode[] = ["CURRENCY_MISMATCH", "PRICE_ABOVE_ORDER", "QUANTITY_ABOVE_RECEIVED", "LINE_NOT_ORDERED"];

/** Steps that build up the agent's view of one invoice. None of them changes company records. */
export const SESSION_TOOLS: Tool<AgentSession>[] = [
  defineTool({
    name: "open_invoice",
    title: "Open the invoice",
    description: "Look at the invoice page. Returns the page image and its size in pixels.",
    input: z.object({}),
    async run(_input, session) {
      const { base64, width, height } = session.page;
      return { data: { page: 1, width, height }, image: { base64, mediaType: "image/webp" } };
    },
  }),
  defineTool({
    name: "record_invoice",
    title: "Record what the invoice says",
    description:
      "Save every field as printed, with its pixel box on the page image as [left, top, right, bottom]. Dates as YYYY-MM-DD, amounts as plain decimals such as 1248.60, VAT rates as a percentage such as 20. Use null for the value and box of a field that is not printed. A line's box covers the whole row. Returns a check of every sum on the invoice. Call it again to correct a misreading.",
    input: extractionSchema,
    async run(extraction, session) {
      session.state.extraction = extraction;
      const problems = checkArithmetic(extraction).map(describeProblem);
      return { data: { recorded: true, sumsAgree: problems.length === 0, problems } };
    },
  }),
  defineTool({
    name: "check_supplier",
    title: "Compare with the supplier record",
    description:
      "State which supplier the invoice is from. Compares the VAT number and bank account you recorded with the supplier master file.",
    input: z.object({ supplierId: z.string().max(20) }),
    async run({ supplierId }, session) {
      session.requireExtraction();
      const supplier = await session.records.supplier(supplierId);
      if (!supplier) throw new ToolError(`There is no supplier ${supplierId}. Use an id from find_supplier.`);
      session.state.supplierId = supplierId;
      const { findings } = await session.assess();
      const differences = findings.filter(({ code }) => SUPPLIER_FINDINGS.includes(code)).map(summarise);
      return { data: { supplier: supplier.name, matches: differences.length === 0, differences } };
    },
  }),
  defineTool({
    name: "match_lines",
    title: "Match with order and receipts",
    description:
      "Say which purchase order line each invoice line corresponds to, judging by the description, or null when none does. Compares prices with the order and quantities with what was received, and returns the differences.",
    input: z.object({ orderNumber: z.string().min(1).max(40), pairs: z.array(linePairSchema).min(1).max(40) }),
    async run({ orderNumber, pairs }, session) {
      const { lines } = session.requireExtraction();
      if (session.state.supplierId === null) throw new ToolError("Call check_supplier first.");
      const order = await session.records.order(orderNumber);
      if (!order) throw new ToolError(`There is no purchase order ${orderNumber}.`);
      if (order.supplierId !== session.state.supplierId) {
        throw new ToolError(`Order ${orderNumber} belongs to another supplier (${order.supplierId}).`);
      }
      const isComplete =
        pairs.length === lines.length && lines.every((_, index) => pairs.some((pair) => pair.invoiceLine === index + 1));
      if (!isComplete) throw new ToolError(`Give one pair for each of the ${lines.length} invoice lines.`);
      const unknown = pairs.find(
        (pair) => pair.orderLine !== null && !order.lines.some(({ lineNo }) => lineNo === pair.orderLine),
      );
      if (unknown) throw new ToolError(`Order ${orderNumber} has no line ${unknown.orderLine}.`);

      session.state.orderNumber = orderNumber;
      session.state.pairs = pairs;
      const { findings, comparisons } = await session.assess();
      const differences = findings.filter(({ code }) => MATCH_FINDINGS.includes(code)).map(summarise);
      return {
        data: {
          agrees: differences.length === 0,
          differences,
          lines: comparisons.map(({ line, orderLine, billedQuantity, receivedQuantity, billedPrice, orderedPrice }) => ({
            line,
            orderLine,
            billedQuantity,
            receivedQuantity,
            billedPrice,
            orderedPrice,
          })),
        },
      };
    },
  }),
  defineTool({
    name: "submit_proposal",
    title: "Propose a decision",
    description:
      "Finish by proposing what a person should do. This does not pay, post or send anything. Refused if you propose approval while any check has failed.",
    input: proposalSchema,
    async run(proposal, session) {
      const { findings } = await session.assess();
      if (proposal.decision === "approve" && findings.length > 0) {
        throw new ToolRefusal(`Approval cannot be proposed: ${findings.map(({ title }) => title).join("; ")}.`);
      }
      const unknown = proposal.accounts.find(({ accountCode }) => !isExpenseAccount(accountCode));
      if (unknown) throw new ToolError(`${unknown.accountCode} is not an expense account.`);
      session.state.proposal = proposal;
      return { data: { submitted: true, failedChecks: findings.map(summarise) } };
    },
  }),
];

function describeProblem(problem: ArithmeticProblem) {
  if (problem.kind === "rate") return problem;
  const { printedMinor, expectedMinor, ...where } = problem;
  return { ...where, printed: fromMinor(printedMinor), expected: fromMinor(expectedMinor) };
}

function summarise({ title, detail }: Finding) {
  return { title, detail };
}
