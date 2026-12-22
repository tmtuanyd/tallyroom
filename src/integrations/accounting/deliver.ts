import type { Entry } from "@/domain/types";
import { AccountingError, type AccountingFailure, type AccountingSystem } from "./adapter";

export interface DeliveryAttempt {
  number: number;
  outcome: "recorded" | "already_recorded" | AccountingFailure["kind"];
  detail: string;
  startedAt: Date;
  durationMs: number;
}

export type DeliveryResult =
  | { status: "recorded"; externalId: string }
  | { status: "rejected"; reason: string }
  /** Out of attempts. Whether the bill exists is unknown, so only the same key may be tried again. */
  | { status: "unconfirmed" };

export interface DeliveryPolicy {
  maxAttempts: number;
  timeoutMs: number;
  /** Doubles after each failure. */
  backoffMs: number;
}

export const DELIVERY_POLICY: DeliveryPolicy = { maxAttempts: 4, timeoutMs: 1_200, backoffMs: 250 };

/** Tries until the accounting system gives a final answer or the attempts run out, always with the same key. */
export async function deliverBill(input: {
  system: AccountingSystem;
  entry: Entry;
  idempotencyKey: string;
  policy: DeliveryPolicy;
  /** Continues the numbering when a person retries. */
  firstAttempt: number;
  onAttempt(attempt: DeliveryAttempt): Promise<void>;
}): Promise<DeliveryResult> {
  const { system, entry, idempotencyKey, policy, firstAttempt, onAttempt } = input;
  for (let tried = 0; tried < policy.maxAttempts; tried++) {
    const startedAt = new Date();
    const began = performance.now();
    const attempt = { number: firstAttempt + tried, startedAt };
    const elapsed = () => Math.round(performance.now() - began);
    try {
      const { externalId, alreadyRecorded } = await system.postBill(entry, {
        idempotencyKey,
        signal: AbortSignal.timeout(policy.timeoutMs),
      });
      await onAttempt({
        ...attempt,
        outcome: alreadyRecorded ? "already_recorded" : "recorded",
        detail: alreadyRecorded ? `Already saved as ${externalId} by an earlier attempt. Nothing was added` : `Saved as ${externalId}`,
        durationMs: elapsed(),
      });
      return { status: "recorded", externalId };
    } catch (error) {
      if (!(error instanceof AccountingError)) throw error;
      const { failure } = error;
      await onAttempt({ ...attempt, outcome: failure.kind, detail: describe(failure, policy), durationMs: elapsed() });
      if (failure.kind === "rejected") return { status: "rejected", reason: failure.reason };
      const isLast = tried === policy.maxAttempts - 1;
      if (!isLast) await pause(failure.kind === "rate_limited" ? failure.retryAfterMs : policy.backoffMs * 2 ** tried);
    }
  }
  return { status: "unconfirmed" };
}

function describe(failure: AccountingFailure, { timeoutMs }: DeliveryPolicy): string {
  switch (failure.kind) {
    case "timeout":
      return `No answer within ${timeoutMs / 1000} s. The bill may have been saved`;
    case "rate_limited":
      return `Asked to wait ${failure.retryAfterMs / 1000} s`;
    case "unavailable":
      return "Could not connect";
    case "rejected":
      return failure.reason;
  }
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
