import Link from "next/link";
import type { AuditEvent } from "@/contracts/invoice";
import { Time } from "./time";

const MARKS: Record<AuditEvent["actorKind"], string> = {
  person: "bg-ink",
  agent: "bg-carbon",
  system: "bg-sheet shadow-[inset_0_0_0_2px_var(--line-strong)]",
};

/** Audit events, newest first. The mark tells people, the agent and the app apart, and the name says it in words. */
export function EventList({ events, linkInvoices }: { events: AuditEvent[]; linkInvoices: boolean }) {
  return (
    <ol>
      {events.map(({ id, invoiceId, actorKind, actorName, summary, at }) => (
        <li key={id} className="grid grid-cols-[0.75rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-line py-3">
          <span aria-hidden className={`size-2.5 rounded-full ${MARKS[actorKind]}`} />
          <div className="min-w-0">
            <p className="text-sm font-semibold">{actorName}</p>
            {linkInvoices && invoiceId ? (
              <Link href={`/invoices/${invoiceId}`} className="block [overflow-wrap:anywhere] text-soft decoration-line-strong underline-offset-4 hover:text-ink hover:underline">
                {summary}
              </Link>
            ) : (
              <p className="[overflow-wrap:anywhere] text-soft">{summary}</p>
            )}
          </div>
          <span className="text-sm text-faint">
            <Time at={at} withDate />
          </span>
        </li>
      ))}
    </ol>
  );
}
