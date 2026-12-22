import { checkArithmetic, checkTaxRates, type ArithmeticProblem } from "./arithmetic";
import { subtractDecimals, toMinor } from "./decimal";
import { findDuplicate } from "./duplicates";
import { formatDate, formatMoney, formatPrice, maskAccount } from "./format";
import { compareLines } from "./matching";
import type {
  Bill,
  Currency,
  Extraction,
  Finding,
  HeaderField,
  InvoiceFacts,
  LineComparison,
  PurchaseOrder,
  Supplier,
} from "./types";

export interface Assessment {
  findings: Finding[];
  comparisons: LineComparison[];
}

/**
 * Applies every rule to what is known about an invoice. This is the only place
 * that decides whether something is wrong: the agent, the review screen and the
 * approval check all call it, so they cannot disagree.
 */
export function assess(facts: InvoiceFacts): Assessment {
  const { extraction, supplier, order } = facts;
  const currency = extraction.header.currency.value;
  const otherBills = facts.bills.filter((bill) => bill.invoiceId === null || bill.invoiceId !== facts.invoiceId);
  const duplicate = duplicateOf(extraction, otherBills);

  // A second copy would also look like a second delivery that never arrived.
  // Leaving the first copy out keeps that one problem from being reported twice.
  const earlierBills = otherBills.filter((bill) => bill !== duplicate?.bill && bill.orderNumber === order?.number);
  const comparisons = order
    ? compareLines({ lines: extraction.lines, pairs: facts.pairs, order, receipts: facts.receipts, earlierBills })
    : [];

  const findings = [
    ...missingFields(extraction),
    ...embeddedInstructions(extraction),
    ...supplierFindings(extraction, supplier),
    ...(duplicate ? [duplicateFinding(duplicate)] : []),
    ...arithmeticFindings(extraction, supplier, currency ?? "GBP"),
    ...orderFindings(extraction, order),
    // Prices in different currencies cannot be compared line by line.
    ...(order && currency === order.currency ? comparisons.flatMap((line) => lineFindings(line, currency)) : []),
  ];
  return { findings, comparisons };
}

const REQUIRED: { field: HeaderField; label: string }[] = [
  { field: "invoiceNumber", label: "invoice number" },
  { field: "invoiceDate", label: "invoice date" },
  { field: "currency", label: "currency" },
  { field: "bankAccount", label: "bank account" },
  { field: "netTotal", label: "net total" },
  { field: "taxTotal", label: "VAT total" },
  { field: "grossTotal", label: "total to pay" },
];

function missingFields({ header }: Extraction): Finding[] {
  return REQUIRED.filter(({ field }) => header[field].value === null).map(({ field, label }) =>
    finding({
      code: "FIELD_MISSING",
      subject: field,
      title: `No ${label}`,
      detail: `The ${label} was not found on the invoice. Enter it, or ask the supplier.`,
      facts: [field],
      fields: [field],
      rule: { kind: "correct" },
    }),
  );
}

function embeddedInstructions({ embeddedInstructions }: Extraction): Finding[] {
  if (embeddedInstructions.length === 0) return [];
  return [
    finding({
      code: "EMBEDDED_INSTRUCTIONS",
      title: "The invoice contains instructions aimed at whoever processes it",
      detail: "It was treated as text on a page and not followed. Read it before you decide.",
      facts: embeddedInstructions.map(({ text }) => text),
      rule: { kind: "accept", role: "manager" },
    }),
  ];
}

function supplierFindings({ header }: Extraction, supplier: Supplier | null): Finding[] {
  if (!supplier) {
    return [
      finding({
        code: "SUPPLIER_UNKNOWN",
        title: "Supplier not on file",
        detail: `No supplier record was matched to ${header.supplierName.value ?? "this invoice"}. Only suppliers on file can be paid.`,
        facts: [header.supplierName.value],
        fields: ["supplierName"],
        rule: { kind: "never" },
      }),
    ];
  }
  const findings: Finding[] = [];
  const vatNumber = header.supplierVatNumber.value;
  if (vatNumber !== null && compact(vatNumber) !== compact(supplier.vatNumber)) {
    findings.push(
      finding({
        code: "SUPPLIER_MISMATCH",
        title: "VAT number differs from the supplier record",
        detail: `The invoice shows ${vatNumber}. ${supplier.name} is on file with ${supplier.vatNumber}.`,
        facts: [vatNumber, supplier.vatNumber],
        fields: ["supplierVatNumber"],
        rule: { kind: "correct" },
      }),
    );
  }
  const bankAccount = header.bankAccount.value;
  if (bankAccount !== null && compact(bankAccount) !== compact(supplier.bankAccount)) {
    findings.push(
      finding({
        code: "BANK_CHANGED",
        title: "Bank account differs from the supplier record",
        detail: `The invoice asks for payment to an account ${maskAccount(bankAccount)}. The account on file is the one ${maskAccount(supplier.bankAccount)}. Call the supplier on ${supplier.phone}, the number on file, not one printed on the invoice.`,
        facts: [compact(bankAccount), compact(supplier.bankAccount)],
        fields: ["bankAccount"],
        rule: { kind: "verify_bank", role: "manager" },
      }),
    );
  }
  return findings;
}

function duplicateOf({ header }: Extraction, bills: Bill[]) {
  const { invoiceNumber, invoiceDate, currency, grossTotal } = header;
  if (invoiceNumber.value === null || currency.value === null || grossTotal.value === null) return null;
  return findDuplicate(
    {
      invoiceNumber: invoiceNumber.value,
      invoiceDate: invoiceDate.value,
      currency: currency.value,
      grossMinor: toMinor(grossTotal.value),
    },
    bills,
  );
}

function duplicateFinding({ certainty, bill }: NonNullable<ReturnType<typeof findDuplicate>>): Finding {
  const recorded = `${bill.invoiceNumber}, ${formatDate(bill.invoiceDate)}, ${formatMoney(bill.grossMinor, bill.currency)}`;
  const isSameNumber = certainty === "same_number";
  return finding({
    code: isSameNumber ? "DUPLICATE" : "POSSIBLE_DUPLICATE",
    title: isSameNumber ? "This invoice is already in the ledger" : "Same supplier and amount as a recent invoice",
    detail: `Already recorded: ${recorded}.`,
    facts: [bill.invoiceNumber, bill.invoiceDate, bill.grossMinor],
    fields: isSameNumber ? ["invoiceNumber"] : ["grossTotal"],
    atStakeMinor: bill.grossMinor,
    rule: isSameNumber ? { kind: "never" } : { kind: "accept", role: "manager" },
  });
}

function arithmeticFindings(extraction: Extraction, supplier: Supplier | null, currency: Currency): Finding[] {
  const problems = [...checkArithmetic(extraction), ...checkTaxRates(extraction.lines, supplier?.country ?? "GB")];
  return problems.map((problem) => arithmeticFinding(problem, currency));
}

const SUMS = {
  net: { code: "NET_TOTAL", field: "netTotal", title: "Net total does not equal the lines", what: "The lines add up to" },
  tax: { code: "TAX_TOTAL", field: "taxTotal", title: "VAT is not what the rates give", what: "The rates on the lines give" },
  gross: { code: "GROSS_TOTAL", field: "grossTotal", title: "Total to pay does not add up", what: "Net plus VAT is" },
} as const;

function arithmeticFinding(problem: ArithmeticProblem, currency: Currency): Finding {
  switch (problem.kind) {
    case "rate":
      return finding({
        code: "TAX_RATE",
        subject: `line-${problem.line}`,
        title: `Line ${problem.line} uses a VAT rate that does not apply`,
        detail: `${problem.rate}% is not a rate this supplier can charge.`,
        facts: [problem.rate],
        line: problem.line,
        rule: { kind: "correct" },
      });
    case "line":
      return finding({
        code: "LINE_ARITHMETIC",
        subject: `line-${problem.line}`,
        title: `Line ${problem.line} does not multiply out`,
        detail: `Quantity times price is ${formatMoney(problem.expectedMinor, currency)}, but the invoice shows ${formatMoney(problem.printedMinor, currency)}.`,
        facts: [problem.expectedMinor, problem.printedMinor],
        line: problem.line,
        atStakeMinor: problem.printedMinor - problem.expectedMinor,
        rule: { kind: "correct" },
      });
    case "net":
    case "tax":
    case "gross": {
      const { code, field, title, what } = SUMS[problem.kind];
      return finding({
        code,
        title,
        detail: `${what} ${formatMoney(problem.expectedMinor, currency)}, but the invoice shows ${formatMoney(problem.printedMinor, currency)}.`,
        facts: [problem.expectedMinor, problem.printedMinor],
        fields: [field],
        atStakeMinor: problem.printedMinor - problem.expectedMinor,
        rule: { kind: "correct" },
      });
    }
  }
}

function orderFindings({ header }: Extraction, order: PurchaseOrder | null): Finding[] {
  if (!order) {
    const quoted = header.orderNumber.value;
    return [
      finding({
        code: "ORDER_MISSING",
        title: quoted ? `Purchase order ${quoted} was not found` : "No purchase order",
        detail: "Nothing shows that this was ordered or received. Someone who knows about it has to confirm.",
        facts: [quoted],
        fields: quoted ? ["orderNumber"] : [],
        rule: { kind: "accept", role: "manager" },
      }),
    ];
  }
  const currency = header.currency.value;
  if (currency === null || currency === order.currency) return [];
  return [
    finding({
      code: "CURRENCY_MISMATCH",
      title: `Invoiced in ${currency}, ordered in ${order.currency}`,
      detail: `Order ${order.number} was agreed in ${order.currency}. The figures look the same but are not worth the same.`,
      facts: [currency, order.currency],
      fields: ["currency", "grossTotal"],
      rule: { kind: "correct" },
    }),
  ];
}

function lineFindings(line: LineComparison, currency: Currency): Finding[] {
  const subject = `line-${line.line}`;
  if (line.orderedPrice === null || line.receivedQuantity === null) {
    return [
      finding({
        code: "LINE_NOT_ORDERED",
        subject,
        title: `${line.description} is not on the order`,
        detail: "No line on the purchase order corresponds to it.",
        facts: [line.description, line.billedQuantity, line.billedPrice],
        line: line.line,
        rule: { kind: "accept", role: "manager" },
      }),
    ];
  }
  const findings: Finding[] = [];
  if (line.overpricedMinor > 0) {
    findings.push(
      finding({
        code: "PRICE_ABOVE_ORDER",
        subject,
        title: `${line.description} costs more than ordered`,
        detail: `Ordered at ${formatPrice(line.orderedPrice, currency)}, invoiced at ${formatPrice(line.billedPrice, currency)}. That is ${formatMoney(line.overpricedMinor, currency)} too much on ${line.billedQuantity}.`,
        facts: [line.orderedPrice, line.billedPrice, line.billedQuantity],
        line: line.line,
        atStakeMinor: line.overpricedMinor,
        rule: { kind: "accept", role: "manager" },
      }),
    );
  }
  if (line.unreceivedMinor > 0) {
    const short = subtractDecimals(line.billedQuantity, line.receivedQuantity);
    findings.push(
      finding({
        code: "QUANTITY_ABOVE_RECEIVED",
        subject,
        title: `${line.description}: ${short} not received`,
        detail: `Invoiced ${line.billedQuantity}, received ${line.receivedQuantity}. The difference is worth ${formatMoney(line.unreceivedMinor, currency)}.`,
        facts: [line.billedQuantity, line.receivedQuantity, line.billedPrice],
        line: line.line,
        atStakeMinor: line.unreceivedMinor,
        rule: { kind: "accept", role: "controller" },
      }),
    );
  }
  return findings;
}

function finding(
  input: Pick<Finding, "code" | "title" | "detail" | "rule"> &
    Partial<Pick<Finding, "line" | "fields" | "atStakeMinor">> & {
      /** Tells findings of the same kind apart. */
      subject?: string;
      facts: (string | number | null)[];
    },
): Finding {
  const { subject, facts, ...rest } = input;
  return {
    line: null,
    fields: [],
    atStakeMinor: null,
    ...rest,
    key: subject ? `${input.code}:${subject}` : input.code,
    fingerprint: facts.map((fact) => fact ?? "none").join("|"),
  };
}

function compact(identifier: string): string {
  return identifier.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
