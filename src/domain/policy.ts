import { BASE_CURRENCY, type Currency, type Role } from "./types";

/** Every number and list that finance, not engineering, would own. */

export const PRICE_TOLERANCE = { percent: "1", maxMinor: 500 } as const;

/** Rounding differences on a printed invoice, per checked sum. */
export const ROUNDING_TOLERANCE_MINOR = 1;

/** Same supplier and amount within this many days looks like a second copy. */
export const DUPLICATE_WINDOW_DAYS = 45;

/** Rates that may appear on an invoice, by the supplier's country. */
export const TAX_RATES: Record<string, readonly string[]> = { GB: ["0", "5", "20"] };
/** Suppliers abroad invoice without VAT; the buyer accounts for it (reverse charge). */
export const FOREIGN_TAX_RATES: readonly string[] = ["0"];

export const ACCOUNTS = {
  "2100": "Accounts payable",
  "2200": "VAT on purchases",
  "1410": "Kitchen equipment",
  "5010": "Food purchases",
  "5020": "Drinks purchases",
  "5110": "Tableware and small equipment",
  "6110": "Linen and laundry",
  "6120": "Cleaning",
  "6130": "Packaging and disposables",
  "6210": "Repairs and maintenance",
  "6310": "Office supplies",
  "6410": "Delivery and freight",
  "6990": "Uncoded purchases",
} as const;
export type AccountCode = keyof typeof ACCOUNTS;

export const PAYABLES_ACCOUNT = "2100" satisfies AccountCode;
export const VAT_ACCOUNT = "2200" satisfies AccountCode;
export const UNCODED_ACCOUNT = "6990" satisfies AccountCode;
export const EXPENSE_ACCOUNTS = (Object.keys(ACCOUNTS) as AccountCode[]).filter(
  (code) => code !== PAYABLES_ACCOUNT && code !== VAT_ACCOUNT,
);

export function isExpenseAccount(code: string): code is AccountCode {
  return (EXPENSE_ACCOUNTS as string[]).includes(code);
}

/** Sample month-end rates, sterling per unit. Not market data. */
const RATES: Record<Currency, string> = { GBP: "1", EUR: "0.8462", USD: "0.7514" };

export function rateToBase(currency: Currency): string {
  return currency === BASE_CURRENCY ? "1" : RATES[currency];
}

/** Largest invoice, in sterling minor units, each role may approve. */
const APPROVAL_LIMIT_MINOR: Record<Role, number> = {
  clerk: 100_000,
  manager: 1_000_000,
  controller: Number.POSITIVE_INFINITY,
};

export function approvalLimitMinor(role: Role): number {
  return APPROVAL_LIMIT_MINOR[role];
}

export const ROLE_NAMES: Record<Role, string> = {
  clerk: "Accounts payable clerk",
  manager: "Finance manager",
  controller: "Financial controller",
};

const RANK: Record<Role, number> = { clerk: 0, manager: 1, controller: 2 };

export function roleAtLeast(role: Role, required: Role): boolean {
  return RANK[role] >= RANK[required];
}

export function lowestRoleFor(baseGrossMinor: number): Role {
  if (baseGrossMinor <= APPROVAL_LIMIT_MINOR.clerk) return "clerk";
  return baseGrossMinor <= APPROVAL_LIMIT_MINOR.manager ? "manager" : "controller";
}
