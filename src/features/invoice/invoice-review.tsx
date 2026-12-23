"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import type { InvoiceDetail } from "@/contracts/invoice";
import type { AccountingMode } from "@/contracts/workspace";
import { isOpenForReview } from "@/domain/approval";
import { toMinor } from "@/domain/decimal";
import { formatDate, formatMoney } from "@/domain/format";
import { useShortcuts } from "@/features/shell/shortcuts";
import { Button, Key } from "@/features/ui/button";
import { EventList } from "@/features/ui/event-list";
import { Status } from "@/features/ui/status";
import { ActionBar } from "./action-bar";
import { extractionFrom, placesOfStep } from "./describe-step";
import { DocumentPane } from "./document-pane";
import { FieldsView } from "./fields-view";
import { placesOfFinding, problemPlaces, type Place } from "./places";
import { ReviewView } from "./review-view";
import { StepsView } from "./steps-view";
import { useAgentRun } from "./use-agent-run";
import { useInvoice, usePosting } from "./use-invoice";

const VIEWS = [
  { id: "review", label: "Review" },
  { id: "fields", label: "Fields" },
  { id: "steps", label: "Agent steps" },
  { id: "history", label: "History" },
] as const;
type View = (typeof VIEWS)[number]["id"];

/** The bar at the top of every page. */
const SHELL_HEIGHT = 56;

export interface Neighbours {
  position: number;
  total: number;
  previous: string | null;
  next: string | null;
  /** The next one that still needs somebody. */
  nextOpen: string | null;
}

export function InvoiceReview({
  initial,
  neighbours,
  accountingMode,
  isLive,
}: {
  initial: InvoiceDetail;
  neighbours: Neighbours;
  accountingMode: AccountingMode;
  isLive: boolean;
}) {
  const router = useRouter();
  const [view, showView] = useView(initial.status === "NEW" ? "steps" : "review");
  const { live, start, isStreaming } = useAgentRun(initial.id);
  const posting = usePosting(initial.id);
  const invoice = useInvoice(initial, { pollEvery: posting.isPending ? 300 : false });
  const { status, supplier, sender } = invoice;

  const isReading = isStreaming || status === "READING";
  const isUnread = isReading || status === "NEW";
  // While it reads, the steps are all there is. Afterwards the stored invoice counts.
  const run = isStreaming || live.phase === "failed" ? live.run : invoice.run;
  const extraction = isUnread ? extractionFrom(run?.steps ?? []) : invoice.extraction;

  const [chosen, setFocus] = useState<Place[]>(() => firstPlaces(initial));
  const focus = isReading ? placesOfStep(live.current?.tool ?? "", extraction) : chosen;

  const canRead = !isReading && (status === "NEW" || isOpenForReview(status));
  const panel = useRef<HTMLDivElement>(null);
  function setView(next: View) {
    showView(next);
    // The new view starts at its top, not where the last one happened to be scrolled to.
    const top = panel.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy({ top: top - SHELL_HEIGHT, behavior: "instant" });
  }
  async function read() {
    if (!canRead) return;
    setView("steps");
    setFocus([]);
    if (await start()) setView("review");
  }
  const go = (id: string | null) => id && router.push(`/invoices/${id}`);
  useShortcuts({
    "1": () => setView("review"),
    "2": () => setView("fields"),
    "3": () => setView("steps"),
    "4": () => setView("history"),
    j: () => moveStop(panel.current, 1),
    k: () => moveStop(panel.current, -1),
    "[": () => go(neighbours.previous),
    "]": () => go(neighbours.next),
    r: () => void read(),
    a: () => panel.current?.querySelector<HTMLElement>("[data-approve]")?.focus(),
    u: () => router.push("/"),
  });

  const header = extraction?.header;
  const gross = header?.grossTotal.value;
  return (
    <div className="grid flex-1 bg-sheet lg:grid-cols-[minmax(0,1fr)_minmax(33rem,46%)]">
      <DocumentPane
        invoice={invoice}
        extraction={extraction}
        problems={isUnread ? new Set() : problemPlaces(invoice)}
        focus={focus}
        onFocus={(places) => {
          setFocus(places);
          if (!isReading && view !== "fields") setView("fields");
        }}
        isReading={isReading}
        justPosted={posting.isSuccess}
      />
      <div ref={panel} className="flex min-w-0 flex-col border-line lg:border-l">
        <header className="px-4 pt-4 lg:px-8 lg:pt-5">
          <Pager neighbours={neighbours} />
          <div className="mt-3 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl max-sm:text-xl">{supplier?.name ?? header?.supplierName.value ?? "New invoice"}</h1>
              <p className="figures mt-0.5 [overflow-wrap:anywhere] text-soft">
                {header?.invoiceNumber.value ?? `From ${sender}`}
                {header?.dueDate.value && `, due ${formatDate(header.dueDate.value)}`}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              {gross && header.currency.value && (
                <span className="figures text-2xl font-semibold tracking-tight max-sm:text-xl">{formatMoney(toMinor(gross), header.currency.value)}</span>
              )}
              <Status
                status={isStreaming ? "READING" : status}
                decision={invoice.proposal?.decision ?? null}
                openFindings={invoice.findings.filter(({ clearance }) => !clearance).length}
              />
            </div>
          </div>
          <Tabs view={view} onChange={setView} />
        </header>
        <div role="tabpanel" id="view" aria-labelledby={`tab-${view}`} className="flex-1 px-4 lg:px-8">
          {view === "history" ? (
            <div className="py-3">
              <EventList events={invoice.history} linkInvoices={false} />
              {invoice.history.length === 0 && <p className="py-6 text-soft">Nothing has happened to this invoice yet.</p>}
            </div>
          ) : view === "steps" ? (
            <div className="py-5">
              {status === "NEW" && live.phase === "idle" ? (
                <Unread isLive={isLive} />
              ) : (
                <StepsView
                  run={run}
                  current={live.current?.tool ?? null}
                  notice={live.notice}
                  error={live.error}
                  isReading={isReading}
                  extraction={extraction}
                  hasCorrections={invoice.corrections.length > 0}
                  onRead={canRead ? () => void read() : null}
                  onFocus={setFocus}
                />
              )}
            </div>
          ) : isUnread || !invoice.extraction ? (
            <div className="grid justify-items-start gap-3 py-8">
              <p className="text-lg font-semibold">{isReading ? "The agent is still reading" : "The agent has not read this one yet"}</p>
              <p className="max-w-[48ch] text-soft">This fills in when it is done.</p>
              <Button look="secondary" onClick={() => setView("steps")}>
                Go to the agent’s steps <Key>3</Key>
              </Button>
            </div>
          ) : view === "fields" ? (
            <FieldsView invoice={invoice} extraction={invoice.extraction} canEdit={isOpenForReview(status)} focus={focus} onFocus={setFocus} />
          ) : (
            <ReviewView
              invoice={invoice}
              extraction={invoice.extraction}
              accountingMode={accountingMode}
              isPosting={posting.isPending}
              focus={focus}
              onFocus={setFocus}
              onCorrect={(places) => {
                setFocus(places);
                setView("fields");
              }}
            />
          )}
        </div>
        <ActionBar
          invoice={invoice}
          isPosting={posting.isPending}
          postError={posting.error}
          isReading={isReading}
          nextId={neighbours.nextOpen}
          onRead={() => void read()}
          onPost={() => {
            setView("review");
            posting.mutate();
          }}
        />
        <p className="sr-only" aria-live="polite">
          {live.phase === "done" && `The agent has finished. ${invoice.proposal?.headline ?? ""}`}
        </p>
      </div>
    </div>
  );
}

/** The view lives in the address, so it survives a reload and can be shared. */
function useView(initial: View): [View, (view: View) => void] {
  const wanted = useSearchParams().get("view");
  const view = VIEWS.find(({ id }) => id === wanted)?.id ?? initial;
  // Replaces the entry: going back leaves the invoice instead of walking through its tabs.
  return [view, (next) => window.history.replaceState(null, "", `?view=${next}`)];
}

function firstPlaces(invoice: InvoiceDetail): Place[] {
  const first = invoice.findings.find(({ clearance }) => !clearance);
  return first && invoice.extraction ? placesOfFinding(first, invoice.extraction) : [];
}

/** J and K step through whatever the open view marks as a stop, in reading order. */
function moveStop(panel: HTMLElement | null, by: 1 | -1) {
  const stops = [...(panel?.querySelectorAll<HTMLElement>("[data-stop]") ?? [])];
  const current = stops.indexOf(document.activeElement as HTMLElement);
  const next = stops[current === -1 ? 0 : current + by];
  next?.focus();
  next?.scrollIntoView({ block: "center", behavior: "smooth" });
}

function Tabs({ view, onChange }: { view: View; onChange(view: View): void }) {
  return (
    <div
      role="tablist"
      aria-label="Invoice"
      className="mt-4 -mb-px flex gap-6 border-b border-line max-sm:gap-5"
      onKeyDown={(event) => {
        const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        const next = VIEWS[(VIEWS.findIndex(({ id }) => id === view) + by + VIEWS.length) % VIEWS.length];
        if (!by || !next) return;
        onChange(next.id);
        document.getElementById(`tab-${next.id}`)?.focus();
      }}
    >
      {VIEWS.map(({ id, label }) => (
        <button
          key={id}
          id={`tab-${id}`}
          type="button"
          role="tab"
          aria-selected={id === view}
          aria-controls="view"
          tabIndex={id === view ? 0 : -1}
          onClick={() => onChange(id)}
          className="-mb-px min-h-11 border-b-2 border-transparent font-semibold whitespace-nowrap text-soft transition-colors hover:text-ink aria-selected:border-carbon aria-selected:text-ink"
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Pager({ neighbours: { position, total, previous, next } }: { neighbours: Neighbours }) {
  const arrow = "grid size-9 place-items-center rounded-control text-soft transition-colors hover:bg-sunk hover:text-ink aria-disabled:pointer-events-none aria-disabled:text-line-strong";
  return (
    <div className="flex items-center justify-between text-sm">
      <Link href="/" className="-ml-1.5 inline-flex min-h-9 items-center gap-1 rounded-control pr-2 font-semibold text-soft hover:text-ink">
        <ChevronLeft aria-hidden className="size-4.5" /> Inbox
      </Link>
      <div className="flex items-center gap-1">
        <span className="figures mr-1 text-soft">
          {position} of {total}
        </span>
        <Link href={previous ? `/invoices/${previous}` : "#"} aria-disabled={!previous} aria-label="Previous invoice" className={arrow}>
          <ChevronLeft aria-hidden className="size-4.5" />
        </Link>
        <Link href={next ? `/invoices/${next}` : "#"} aria-disabled={!next} aria-label="Next invoice" className={arrow}>
          <ChevronRight aria-hidden className="size-4.5" />
        </Link>
      </div>
    </div>
  );
}

function Unread({ isLive }: { isLive: boolean }) {
  return (
    <div className="max-w-[56ch] py-4">
      <h2 className="text-xl">Nobody has read this one yet</h2>
      <p className="mt-2 text-soft">
        The agent will read the page, look up the supplier, the order and the delivery, and then propose what to do. Every step appears here, and each value it reads is marked on the invoice.
      </p>
      <p className="mt-3 text-soft">
        {isLive
          ? "It runs live with Claude, within a limit for each visitor and day."
          : "No model key is set here, so you will see a real run that was recorded earlier. Its tools run again, on your copy of the data."}
      </p>
    </div>
  );
}
