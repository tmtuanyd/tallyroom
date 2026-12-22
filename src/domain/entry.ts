import { convertMinor, toMinor } from "./decimal";
import {
  ACCOUNTS,
  isExpenseAccount,
  PAYABLES_ACCOUNT,
  rateToBase,
  UNCODED_ACCOUNT,
  VAT_ACCOUNT,
  type AccountCode,
} from "./policy";
import type { Entry, InvoiceFacts, Proposal } from "./types";

/**
 * Builds the ledger entry in sterling, or null while something it needs is
 * unknown. Accounts come from the purchase order; the agent's suggestion is
 * used only for lines that have no order line.
 */
export function buildEntry(facts: InvoiceFacts, suggested: Proposal["accounts"]): Entry | null {
  const { extraction, supplier, order, pairs } = facts;
  const { header, lines } = extraction;
  const { invoiceNumber, invoiceDate, dueDate, currency, taxTotal, grossTotal } = header;
  if (!supplier || !invoiceNumber.value || !invoiceDate.value || !currency.value) return null;
  if (taxTotal.value === null || grossTotal.value === null) return null;

  const rate = rateToBase(currency.value);
  const debits = new Map<AccountCode, number>();
  lines.forEach((line, index) => {
    const orderLineNo = pairs.find((pair) => pair.invoiceLine === index + 1)?.orderLine;
    const code =
      order?.lines.find(({ lineNo }) => lineNo === orderLineNo)?.accountCode ??
      suggested.find((suggestion) => suggestion.invoiceLine === index + 1)?.accountCode ??
      UNCODED_ACCOUNT;
    const account = isExpenseAccount(code) ? code : UNCODED_ACCOUNT;
    debits.set(account, (debits.get(account) ?? 0) + toMinor(line.amount));
  });

  const vatMinor = convertMinor(toMinor(taxTotal.value), rate);
  const baseGrossMinor = convertMinor(toMinor(grossTotal.value), rate);
  const converted = [...debits].map(([code, minor]) => ({ code, minor: convertMinor(minor, rate) }));
  // Converting each account separately can leave a penny over. The largest account takes it.
  const difference = baseGrossMinor - vatMinor - converted.reduce((total, { minor }) => total + minor, 0);
  const largest = converted.reduce((a, b) => (b.minor > a.minor ? b : a));
  if (Math.abs(difference) <= converted.length) largest.minor += difference;

  return {
    supplierId: supplier.id,
    invoiceNumber: invoiceNumber.value,
    invoiceDate: invoiceDate.value,
    dueDate: dueDate.value,
    currency: currency.value,
    grossMinor: toMinor(grossTotal.value),
    rate,
    baseGrossMinor,
    lines: [
      ...converted.map(({ code, minor }) => entryLine(code, minor, 0)),
      ...(vatMinor === 0 ? [] : [entryLine(VAT_ACCOUNT, vatMinor, 0)]),
      entryLine(PAYABLES_ACCOUNT, 0, baseGrossMinor),
    ],
  };
}

export function isBalanced(entry: Entry): boolean {
  return entry.lines.reduce((total, line) => total + line.debitMinor - line.creditMinor, 0) === 0;
}

function entryLine(code: AccountCode, debitMinor: number, creditMinor: number) {
  return { accountCode: code, accountName: ACCOUNTS[code], debitMinor, creditMinor };
}
