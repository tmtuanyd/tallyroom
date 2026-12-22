import { Check, CircleDashed, CircleSlash, Clock, Hand, Mail, TriangleAlert } from "lucide-react";
import type { InvoiceDetail } from "@/contracts/invoice";
import type { Proposal } from "@/domain/types";

type Look = { label: string; icon: typeof Check; className: string };

const DECISIONS: Record<Proposal["decision"], Look> = {
  approve: { label: "Ready to approve", icon: Check, className: "text-good" },
  hold: { label: "Hold", icon: Hand, className: "text-wait" },
  reject: { label: "Reject", icon: CircleSlash, className: "text-stop" },
};

const STATUSES: Record<Exclude<InvoiceDetail["status"], "IN_REVIEW">, Look> = {
  NEW: { label: "Not read yet", icon: CircleDashed, className: "text-soft" },
  READING: { label: "Being read", icon: Clock, className: "text-carbon" },
  AWAITING_SUPPLIER: { label: "Waiting for supplier", icon: Mail, className: "text-soft" },
  POSTING: { label: "Being posted", icon: Clock, className: "text-carbon" },
  POST_FAILED: { label: "Not confirmed", icon: TriangleAlert, className: "text-stop" },
  POSTED: { label: "Posted", icon: Check, className: "text-good" },
  REJECTED: { label: "Rejected", icon: CircleSlash, className: "text-soft" },
};

/** Where an invoice stands. While it is in review, that is what the agent proposes. */
export function Status({
  status,
  decision,
  openFindings,
}: {
  status: InvoiceDetail["status"];
  decision: Proposal["decision"] | null;
  openFindings: number;
}) {
  const { label, icon: Icon, className } = lookOf(status, decision, openFindings);
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap ${className}`}>
      <Icon aria-hidden className="size-4" strokeWidth={2.4} />
      {label}
    </span>
  );
}

function lookOf(status: InvoiceDetail["status"], decision: Proposal["decision"] | null, openFindings: number): Look {
  if (status !== "IN_REVIEW") return STATUSES[status];
  // A person has since accepted or corrected everything the agent held it for.
  if (openFindings === 0) return DECISIONS.approve;
  return DECISIONS[decision ?? "hold"];
}
