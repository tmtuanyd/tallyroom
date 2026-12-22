"use client";

import { ArrowRight, Play } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import type { InvoiceDetail } from "@/contracts/invoice";
import { isOpenForReview } from "@/domain/approval";
import { formatMoney } from "@/domain/format";
import { BASE_CURRENCY } from "@/domain/types";
import { Button, buttonClass, Key } from "@/features/ui/button";
import { ErrorNote } from "@/features/ui/notice";
import { useRejection } from "./use-invoice";

/** The one decision this page is for, always in reach. The server checks all of it again. */
export function ActionBar({
  invoice,
  isPosting,
  postError,
  isReading,
  nextId,
  onRead,
  onPost,
}: {
  invoice: InvoiceDetail;
  isPosting: boolean;
  postError: Error | null;
  isReading: boolean;
  nextId: string | null;
  onRead(): void;
  onPost(): void;
}) {
  const [isRejecting, setIsRejecting] = useState(false);
  const { status } = invoice;
  return (
    <div className="sticky bottom-0 z-20 border-t border-line bg-sheet px-4 py-3 shadow-[0_-12px_24px_-18px_rgb(16_23_28/0.4)] max-lg:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] lg:px-8">
      {postError && !isPosting && (
        <div className="mb-2.5">
          <ErrorNote>{postError.message}</ErrorNote>
        </div>
      )}
      {isRejecting && isOpenForReview(status) ? (
        <RejectForm invoiceId={invoice.id} onClose={() => setIsRejecting(false)} />
      ) : (
        <div className="flex items-center gap-x-3 gap-y-2.5 max-sm:flex-wrap">{content()}</div>
      )}
    </div>
  );

  function content() {
    if (isReading) return <p className="py-2 font-medium text-carbon">The agent is reading. It can propose, but not post.</p>;
    if (isPosting || status === "POSTING") return <p className="py-2 font-medium text-carbon">Posting…</p>;
    if (status === "NEW") {
      return (
        <Button look="primary" data-approve onClick={onRead}>
          <Play aria-hidden className="size-4 fill-current" /> Let the agent read it <Key>R</Key>
        </Button>
      );
    }
    if (status === "POSTED" || status === "REJECTED") {
      return (
        <>
          <p className="mr-auto font-medium">{status === "POSTED" ? "Posted. Nothing more to do." : "Rejected. It cannot be posted."}</p>
          <Link href={nextId ? `/invoices/${nextId}` : "/"} data-approve className={buttonClass("primary")}>
            {nextId ? "Next invoice" : "Back to the inbox"} <ArrowRight aria-hidden className="size-4" />
          </Link>
        </>
      );
    }
    if (status === "POST_FAILED") {
      return (
        <>
          <p className="mr-auto max-w-[36ch] text-sm text-soft">It may have been saved. Trying again uses the same key, so it cannot be posted twice.</p>
          <Button look="primary" data-approve onClick={onPost}>
            Try again
          </Button>
        </>
      );
    }
    return <Decision invoice={invoice} onPost={onPost} onReject={() => setIsRejecting(true)} />;
  }
}

function Decision({ invoice, onPost, onReject }: { invoice: InvoiceDetail; onPost(): void; onReject(): void }) {
  const { mayPost, entry, findings } = invoice;
  const reasonId = useId();
  const isSettled = findings.every(({ clearance }) => clearance);
  return (
    <>
      {mayPost.allowed ? (
        <p className="mr-auto font-medium text-good max-sm:hidden">Ready for your approval</p>
      ) : (
        <p id={reasonId} className="mr-auto min-w-0 max-w-[44ch] text-sm font-medium max-sm:w-full">
          {mayPost.reason}
          {isSettled && entry && <span className="font-normal text-soft"> You can act as someone else from the menu at the top.</span>}
        </p>
      )}
      <Button look="danger" onClick={onReject}>
        Reject
      </Button>
      <Button
        look="primary"
        data-approve
        // Focusable even when it is not possible, so the reason can be reached from the keyboard.
        aria-disabled={!mayPost.allowed}
        aria-describedby={mayPost.allowed ? undefined : reasonId}
        onClick={() => mayPost.allowed && onPost()}
        className="figures aria-disabled:cursor-not-allowed aria-disabled:bg-sunk aria-disabled:text-faint aria-disabled:shadow-[inset_0_0_0_1px_var(--line)] max-sm:flex-1"
      >
        Approve and post {entry && formatMoney(entry.baseGrossMinor, BASE_CURRENCY)}
      </Button>
    </>
  );
}

function RejectForm({ invoiceId, onClose }: { invoiceId: string; onClose(): void }) {
  const rejection = useRejection(invoiceId);
  const [reason, setReason] = useState("");
  const id = useId();
  return (
    <form
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      onSubmit={(event) => {
        event.preventDefault();
        rejection.mutate({ reason }, { onSuccess: onClose });
      }}
    >
      <label htmlFor={id} className="font-semibold">
        Why are you rejecting it?
      </label>
      <input id={id} autoFocus required minLength={5} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} className="field mt-1.5" autoComplete="off" />
      {rejection.isError && <ErrorNote>{rejection.error.message}</ErrorNote>}
      <div className="mt-3 flex gap-2">
        <Button look="danger" type="submit" disabled={rejection.isPending || reason.trim().length < 5}>
          {rejection.isPending ? "Rejecting…" : "Reject the invoice"}
        </Button>
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
