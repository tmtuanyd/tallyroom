import { isBalanced } from "./entry";
import { formatMoney } from "./format";
import { approvalLimitMinor, lowestRoleFor, ROLE_NAMES, roleAtLeast } from "./policy";
import { BASE_CURRENCY, type Entry, type Finding, type Role } from "./types";

export interface Actor {
  id: string;
  name: string;
  role: Role;
}

export interface Clearance {
  findingKey: string;
  fingerprint: string;
  actorId: string;
  note: string;
}

export type InvoiceStatus =
  | "NEW"
  | "READING"
  | "IN_REVIEW"
  | "AWAITING_SUPPLIER"
  | "POSTING"
  | "POST_FAILED"
  | "POSTED"
  | "REJECTED";

/** A clearance only covers the exact facts the person saw. */
export function clearanceFor(finding: Finding, clearances: Clearance[]): Clearance | null {
  return (
    clearances.find(
      ({ findingKey, fingerprint }) => findingKey === finding.key && fingerprint === finding.fingerprint,
    ) ?? null
  );
}

export type Verdict = { allowed: true } | { allowed: false; reason: string };
const ALLOWED: Verdict = { allowed: true };
const refuse = (reason: string): Verdict => ({ allowed: false, reason });

/** Only while the invoice is on someone's desk. After a failed post its contents are frozen. */
export function isOpenForReview(status: InvoiceStatus): boolean {
  return status === "IN_REVIEW" || status === "AWAITING_SUPPLIER";
}

export function mayClear(actor: Actor, finding: Finding, status: InvoiceStatus): Verdict {
  if (!isOpenForReview(status)) return refuse("This invoice is not open for review.");
  switch (finding.rule.kind) {
    case "never":
      return refuse("This cannot be accepted. Reject the invoice.");
    case "correct":
      return refuse("Correct the reading, or ask the supplier for a new invoice.");
    case "accept":
    case "verify_bank":
      return roleAtLeast(actor.role, finding.rule.role)
        ? ALLOWED
        : refuse(`Needs a ${ROLE_NAMES[finding.rule.role].toLowerCase()}.`);
  }
}

/** The single answer to "may this person post this invoice now?". */
export function mayPost(input: {
  actor: Actor;
  status: InvoiceStatus;
  findings: Finding[];
  clearances: Clearance[];
  entry: Entry | null;
}): Verdict {
  const { actor, status, findings, clearances, entry } = input;
  if (!isOpenForReview(status)) return refuse("This invoice is not open for review.");
  const open = findings.filter((finding) => !clearanceFor(finding, clearances));
  if (open.length > 0) {
    return refuse(open.length === 1 ? "1 finding is still open." : `${open.length} findings are still open.`);
  }
  if (!entry || !isBalanced(entry)) return refuse("The ledger entry is not complete.");
  if (entry.baseGrossMinor <= 0) return refuse("There is nothing to pay on this invoice.");
  if (entry.baseGrossMinor > approvalLimitMinor(actor.role)) {
    const needed = ROLE_NAMES[lowestRoleFor(entry.baseGrossMinor)].toLowerCase();
    return refuse(
      `${formatMoney(entry.baseGrossMinor, BASE_CURRENCY)} is above your limit of ${formatMoney(approvalLimitMinor(actor.role), BASE_CURRENCY)}. Needs a ${needed}.`,
    );
  }
  const verifiedBank = findings.some(
    (finding) => finding.rule.kind === "verify_bank" && clearanceFor(finding, clearances)?.actorId === actor.id,
  );
  if (verifiedBank) return refuse("You verified the new bank account, so someone else has to approve the payment.");
  return ALLOWED;
}
