import type { Currency } from "./types";

const formatters = new Map<Currency, Intl.NumberFormat>();

export function formatMoney(minor: number, currency: Currency): string {
  let formatter = formatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-GB", { style: "currency", currency });
    formatters.set(currency, formatter);
  }
  return formatter.format(minor / 100);
}

/** A unit price keeps its own precision, so 0.125 is not shown as 0.13. */
export function formatPrice(price: string, currency: Currency): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 4 }).format(Number(price));
}

export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}

/** Shows only the end of an account number. */
export function maskAccount(account: string): string {
  const characters = account.replace(/\s|-/g, "");
  return `ending ${characters.slice(-4)}`;
}
