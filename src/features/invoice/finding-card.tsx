"use client";

import { Check, CircleAlert } from "lucide-react";
import { useId, useState } from "react";
import type { ReviewFinding } from "@/contracts/invoice";
import { formatMoney } from "@/domain/format";
import type { Currency } from "@/domain/types";
import { Button } from "@/features/ui/button";
import { ErrorNote } from "@/features/ui/notice";
import { useClearance } from "./use-invoice";

/** One thing to settle: what is wrong, what it costs, and what this person may do about it. */
export function FindingCard({
  invoiceId,
  finding,
  currency,
  isFocused,
  onLocate,
  onCorrect,
}: {
  invoiceId: string;
  finding: ReviewFinding;
  currency: Currency;
  isFocused: boolean;
  onLocate(): void;
  onCorrect(): void;
}) {
  const [isAnswering, setIsAnswering] = useState(false);
  const { title, detail, atStakeMinor, clearance, mayClear, rule } = finding;

  if (clearance) {
    return (
      <li className="flex gap-3 py-3.5">
        <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-good" strokeWidth={2.6} />
        <div className="min-w-0">
          <button type="button" data-stop onFocus={onLocate} onClick={onLocate} className="rounded-sm text-left font-medium text-soft">
            {title}
          </button>
          <p className="text-sm text-soft">
            {rule.kind === "verify_bank" ? "Confirmed" : "Accepted"} by {clearance.actorName}: {clearance.note}
          </p>
        </div>
      </li>
    );
  }
  return (
    <li
      className={`relative -mx-3 my-1 flex gap-3 rounded-control px-3 py-3.5 transition-colors ${isFocused ? "bg-stop-wash" : ""}`}
      onPointerEnter={onLocate}
    >
      <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-stop" strokeWidth={2.4} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="min-w-0 text-base">
            <button
              type="button"
              data-stop
              onFocus={onLocate}
              onClick={() => (mayClear.allowed ? setIsAnswering(true) : rule.kind === "correct" ? onCorrect() : onLocate())}
              className="rounded-sm text-left"
            >
              {title}
            </button>
          </h3>
          {atStakeMinor !== null && <span className="figures shrink-0 font-semibold text-stop">{formatMoney(atStakeMinor, currency)}</span>}
        </div>
        <p className="mt-0.5 text-soft">{detail}</p>
        {isAnswering && mayClear.allowed ? (
          <ClearanceForm invoiceId={invoiceId} finding={finding} onCancel={() => setIsAnswering(false)} />
        ) : (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            {mayClear.allowed && (
              <Button look="secondary" onClick={() => setIsAnswering(true)}>
                {rule.kind === "verify_bank" ? "I called and confirmed it" : "Accept with a reason"}
              </Button>
            )}
            {rule.kind === "correct" && (
              <Button look="secondary" onClick={onCorrect}>
                Correct the reading
              </Button>
            )}
            {!mayClear.allowed && rule.kind !== "correct" && <p className="text-sm font-medium">{mayClear.reason}</p>}
          </div>
        )}
      </div>
    </li>
  );
}

function ClearanceForm({ invoiceId, finding, onCancel }: { invoiceId: string; finding: ReviewFinding; onCancel(): void }) {
  const clearance = useClearance(invoiceId);
  const [note, setNote] = useState("");
  const id = useId();
  const isBank = finding.rule.kind === "verify_bank";
  return (
    <form
      className="mt-3 animate-arrive"
      onKeyDown={(event) => event.key === "Escape" && onCancel()}
      onSubmit={(event) => {
        event.preventDefault();
        clearance.mutate({ findingKey: finding.key, fingerprint: finding.fingerprint, note });
      }}
    >
      <label htmlFor={id} className="font-semibold">
        {isBank ? "Who confirmed the new account, and how?" : "Why is this all right?"}
      </label>
      <textarea
        id={id}
        autoFocus
        required
        minLength={10}
        maxLength={500}
        rows={2}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        aria-describedby={`${id}-help`}
        className="field mt-1.5 resize-y"
      />
      <p id={`${id}-help`} className="mt-1 text-sm text-soft">
        Goes into the audit log with your name. {isBank && "Someone else then has to approve the payment."}
      </p>
      {clearance.isError && <ErrorNote>{clearance.error.message}</ErrorNote>}
      <div className="mt-3 flex gap-2">
        <Button look="primary" type="submit" disabled={clearance.isPending || note.trim().length < 10}>
          {clearance.isPending ? "Saving…" : isBank ? "Confirm the account" : "Accept"}
        </Button>
        <Button look="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
