"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { InboxItem } from "@/contracts/workspace";
import { formatMoney } from "@/domain/format";
import { useShortcuts } from "@/features/shell/shortcuts";
import { buttonClass, Key } from "@/features/ui/button";
import { Copies } from "@/features/ui/copies";
import { boxStyle, PageImage } from "@/features/ui/page-image";
import { Status } from "@/features/ui/status";
import { Time } from "@/features/ui/time";

const GROUPS: { title: string; statuses: InboxItem["status"][] }[] = [
  { title: "Not read yet", statuses: ["NEW", "READING"] },
  { title: "Needs a decision", statuses: ["IN_REVIEW", "POST_FAILED", "POSTING"] },
  { title: "Waiting for the supplier", statuses: ["AWAITING_SUPPLIER"] },
  { title: "Done", statuses: ["POSTED", "REJECTED"] },
];

export function Inbox({ items }: { items: InboxItem[] }) {
  const router = useRouter();
  const groups = GROUPS.map(({ title, statuses }) => ({ title, items: items.filter(({ status }) => statuses.includes(status)) })).filter(
    (group) => group.items.length > 0,
  );
  const ordered = groups.flatMap((group) => group.items);
  // Opens on a finished review, so the first thing shown is what the agent found.
  const [selectedId, setSelectedId] = useState(() => (ordered.find(({ highlights }) => highlights.length > 0) ?? ordered[0])?.id);
  const selected = ordered.find(({ id }) => id === selectedId) ?? ordered[0];
  const rows = useRef(new Map<string, HTMLAnchorElement>());

  function move(by: 1 | -1) {
    const index = ordered.findIndex(({ id }) => id === selected?.id);
    const next = ordered[index + by];
    // Focusing the row selects it and scrolls it into view.
    if (next) rows.current.get(next.id)?.focus();
  }
  useShortcuts({
    j: () => move(1),
    k: () => move(-1),
    ArrowDown: () => move(1),
    ArrowUp: () => move(-1),
    Enter: () => selected && router.push(`/invoices/${selected.id}`),
  });

  return (
    <div className="grid flex-1 bg-sheet lg:grid-cols-[minmax(0,1fr)_minmax(24rem,34rem)]">
      <div className="min-w-0 pb-10">
        <header className="px-4 pt-7 pb-5 lg:px-6">
          <h1 className="text-2xl">{headline(items)}</h1>
          <p className="mt-1.5 max-w-[62ch] text-soft">
            The agent reads each invoice, checks it against the order and the delivery, and says what it would do. You decide.
          </p>
        </header>
        {groups.map(({ title, items: group }) => (
          <section key={title} aria-label={title} className="mb-6">
            <h2 className="flex items-baseline gap-2 border-b border-line px-4 pb-2 text-base lg:px-6">
              {title} <span className="figures font-normal text-faint">{group.length}</span>
            </h2>
            <ul>
              {group.map((item) => (
                <li key={item.id} className="border-b border-line">
                  <Link
                    href={`/invoices/${item.id}`}
                    ref={(element) => {
                      if (element) rows.current.set(item.id, element);
                      else rows.current.delete(item.id);
                    }}
                    onFocus={() => setSelectedId(item.id)}
                    onPointerMove={() => item.id !== selected?.id && setSelectedId(item.id)}
                    data-selected={item.id === selected?.id}
                    className="grid scroll-my-24 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 -outline-offset-2 transition-colors duration-75 active:bg-carbon-wash lg:px-6 lg:data-[selected=true]:bg-carbon-wash"
                  >
                    <Row item={item} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {selected && <Preview item={selected} />}
    </div>
  );
}

function headline(items: InboxItem[]): string {
  const waiting = items.filter(({ status }) => status === "IN_REVIEW" || status === "POST_FAILED").length;
  const unread = items.filter(({ status }) => status === "NEW").length;
  if (waiting + unread === 0) return "Nothing needs you right now";
  const parts = [
    ...(waiting > 0 ? [`${waiting} ${waiting === 1 ? "invoice needs" : "invoices need"} your decision`] : []),
    ...(unread > 0 ? [`${unread} ${waiting > 0 ? "more " : ""}${unread === 1 ? "has" : "have"} not been read`] : []),
  ];
  return parts.join(", ");
}

function Row({ item }: { item: InboxItem }) {
  const { supplierName, sender, invoiceNumber, headline: summary, documents, currency, grossMinor, status, decision, openFindings } = item;
  return (
    <>
      <span className="block w-10 overflow-hidden rounded-[2px] shadow-[0_0_0_1px_var(--line-strong)] lg:w-11">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.thumbnail} alt="" width={160} height={226} className="block w-full dark-only:brightness-90" />
      </span>
      <span className="min-w-0">
        <span className="flex items-baseline gap-2">
          <span className="truncate font-semibold">{supplierName ?? sender}</span>
          {invoiceNumber && <span className="figures shrink-0 text-sm text-faint">{invoiceNumber}</span>}
        </span>
        <span className="mt-0.5 line-clamp-2 text-sm text-soft lg:line-clamp-1">
          {summary ?? (
            <>
              Received <Time at={item.receivedAt} withDate />
            </>
          )}
        </span>
      </span>
      <span className="flex items-center gap-5">
        <span className="max-sm:hidden">{documents && <Copies documents={documents} />}</span>
        <span className="flex flex-col items-end gap-0.5 sm:w-38">
          {grossMinor !== null && currency && <span className="figures font-semibold">{formatMoney(grossMinor, currency)}</span>}
          <Status status={status} decision={decision} openFindings={openFindings} />
        </span>
      </span>
    </>
  );
}

function Preview({ item }: { item: InboxItem }) {
  const name = item.supplierName ?? item.sender;
  return (
    <aside aria-label="Selected invoice" className="relative bg-desk max-lg:hidden">
      <div className="sticky top-14 flex h-[calc(100dvh-3.5rem)] flex-col">
        <div className="flex min-h-0 flex-1 justify-center overflow-hidden px-8 pt-8">
          <div key={item.id} className="h-full max-w-full animate-arrive [aspect-ratio:1240/1754]">
            <PageImage src={item.page} alt={`Invoice from ${name}`}>
              {item.highlights.map((box, index) => (
                <span key={index} className="absolute rounded-[3px] bg-stop/12 shadow-[0_0_0_2px_#b3261e]" style={boxStyle(box, 9)} />
              ))}
            </PageImage>
          </div>
        </div>
        <div className="relative m-4 mt-5 rounded-panel bg-sheet p-5 shadow-float">
          <h2 className="text-lg">{item.headline ?? "The agent has not read this one yet"}</h2>
          <p className="mt-1.5 line-clamp-4 text-soft">
            {item.explanation ?? `It came from ${item.sender}. Open it and let the agent read it while you watch.`}
          </p>
          <Link href={`/invoices/${item.id}`} className={buttonClass("primary", "mt-4")}>
            {item.status === "NEW" ? "Open and read" : "Open review"} <Key>Enter</Key>
          </Link>
        </div>
      </div>
    </aside>
  );
}
