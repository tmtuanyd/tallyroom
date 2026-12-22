import { DUPLICATE_WINDOW_DAYS } from "./policy";
import type { Bill, Currency } from "./types";

/** "BL 20398", "bl-20398" and "BL20398" are the same invoice number. */
export function normalizeInvoiceNumber(number: string): string {
  return number.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export interface BillCandidate {
  invoiceNumber: string;
  invoiceDate: string | null;
  currency: Currency;
  grossMinor: number;
}

export type DuplicateMatch = { certainty: "same_number" | "same_amount"; bill: Bill };

/** `bills` must already be limited to one supplier. */
export function findDuplicate(candidate: BillCandidate, bills: Bill[]): DuplicateMatch | null {
  const number = normalizeInvoiceNumber(candidate.invoiceNumber);
  const sameNumber = bills.find((bill) => normalizeInvoiceNumber(bill.invoiceNumber) === number);
  if (sameNumber) return { certainty: "same_number", bill: sameNumber };

  const { invoiceDate } = candidate;
  if (invoiceDate === null) return null;
  const sameAmount = bills.find(
    (bill) =>
      bill.currency === candidate.currency &&
      bill.grossMinor === candidate.grossMinor &&
      daysBetween(bill.invoiceDate, invoiceDate) <= DUPLICATE_WINDOW_DAYS,
  );
  return sameAmount ? { certainty: "same_amount", bill: sameAmount } : null;
}

function daysBetween(a: string, b: string): number {
  return Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
}
