import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import type { InvoiceDetail } from "@/contracts/invoice";

/** Every attempt to post, as it happens. The key is what makes the later ones harmless. */
export function PostingProgress({ posting, isWorking, status }: { posting: InvoiceDetail["posting"]; isWorking: boolean; status: InvoiceDetail["status"] }) {
  const attempts = posting?.attempts ?? [];
  return (
    <div className="mt-5 rounded-panel bg-sunk p-5" aria-live="polite">
      <h2 className="text-lg">{titleOf(status, isWorking, posting)}</h2>
      {posting && (
        <p className="mt-0.5 text-sm text-soft">
          Approved by {posting.approvedBy}. Every attempt carries the key <code className="[overflow-wrap:anywhere]">{posting.idempotencyKey}</code>
        </p>
      )}
      <ol className="mt-4 grid gap-2.5">
        {attempts.map(({ number, outcome, detail, durationMs }) => {
          const isDone = outcome === "recorded" || outcome === "already_recorded";
          return (
            <li key={number} className="grid animate-arrive grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-3">
              {isDone ? (
                <Check aria-hidden className="mt-0.5 size-5 text-good" strokeWidth={2.8} />
              ) : (
                <TriangleAlert aria-hidden className="mt-0.5 size-5 text-wait" />
              )}
              <p>
                <span className="font-semibold">Attempt {number}:</span> {detail}.
              </p>
              <span className="figures text-sm text-faint">{durationMs} ms</span>
            </li>
          );
        })}
        {isWorking && (
          <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 font-semibold text-carbon">
            <LoaderCircle aria-hidden className="mt-0.5 size-5 animate-spin" />
            Attempt {attempts.length + 1}: waiting for the accounting system
          </li>
        )}
      </ol>
    </div>
  );
}

function titleOf(status: InvoiceDetail["status"], isWorking: boolean, posting: InvoiceDetail["posting"]): string {
  if (isWorking) return "Posting to accounting";
  if (status === "POSTED") return `Posted as ${posting?.externalId}`;
  return "Accounting did not confirm the bill";
}
