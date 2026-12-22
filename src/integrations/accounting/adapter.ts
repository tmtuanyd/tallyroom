import type { Entry } from "@/domain/types";

/** What Tallyroom needs from an accounting system. Xero, NetSuite or QuickBooks would each be one implementation. */
export interface AccountingSystem {
  /**
   * Records a bill. Sending the same key again must return the first bill
   * instead of creating another. Throws an AccountingError when it cannot.
   */
  postBill(entry: Entry, options: { idempotencyKey: string; signal: AbortSignal }): Promise<PostedBill>;
}

export interface PostedBill {
  externalId: string;
  /** The system already had this bill from an earlier request with the same key. */
  alreadyRecorded: boolean;
}

export type AccountingFailure =
  /** No answer in time. The bill may or may not have been saved. */
  | { kind: "timeout" }
  | { kind: "rate_limited"; retryAfterMs: number }
  | { kind: "unavailable" }
  /** A final answer: this bill will not be accepted, and was not saved. */
  | { kind: "rejected"; reason: string };

export class AccountingError extends Error {
  constructor(readonly failure: AccountingFailure) {
    super(failure.kind);
  }
}
