"use client";

import { Download } from "lucide-react";
import { useEffect, useRef } from "react";
import type { InvoiceDetail } from "@/contracts/invoice";
import type { Extraction } from "@/domain/types";
import { boxStyle, PageImage } from "@/features/ui/page-image";
import { placesOf, type Place } from "./places";

/**
 * The invoice with a box around every value the agent read. Boxes are for the
 * pointer; the fields panel offers the same values to the keyboard, in order.
 */
export function DocumentPane({
  invoice,
  extraction,
  problems,
  focus,
  onFocus,
  isReading,
  justPosted,
}: {
  invoice: Pick<InvoiceDetail, "document" | "sender" | "status" | "supplier">;
  extraction: Extraction | null;
  problems: Set<Place>;
  focus: Place[];
  onFocus(places: Place[]): void;
  isReading: boolean;
  justPosted: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pane = scroller.current;
    const box = focus[0] && pane?.querySelector<HTMLElement>(`[data-place="${CSS.escape(focus[0])}"]`);
    if (!pane || !box) return;
    // Scrolls the pane alone. scrollIntoView would also move the page under the reader.
    const above = box.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    if (above < 40 || above + box.offsetHeight > pane.clientHeight - 40) pane.scrollBy({ top: above - pane.clientHeight / 3, behavior: "smooth" });
  }, [focus]);
  const name = invoice.supplier?.name ?? invoice.sender;

  return (
    <div ref={scroller} className="relative bg-desk px-4 py-5 overflow-y-auto max-lg:h-[42dvh] max-lg:border-b lg:sticky lg:top-14 lg:h-[calc(100dvh-3.5rem)] lg:px-9 lg:py-8">
      <div className="mx-auto max-w-[52rem]">
        <PageImage src={invoice.document.page} alt={`Invoice from ${name}`} isUrgent>
          {extraction &&
            placesOf(extraction).map(({ place, box }, index) => {
              const isFocused = focus.includes(place);
              const isProblem = problems.has(place);
              return (
                <span
                  key={place}
                  data-place={place}
                  onClick={() => onFocus([place])}
                  style={{ ...boxStyle(box, isFocused || isProblem ? 9 : 5), animationDelay: isReading ? `${index * 45}ms` : "0ms" }}
                  className={`absolute cursor-pointer rounded-[3px] transition-[box-shadow,background-color] duration-150 ${isReading ? "animate-trace" : ""} ${boxLook(isFocused, isProblem)}`}
                />
              );
            })}
          {(invoice.status === "POSTED" || invoice.status === "REJECTED") && (
            <Stamp text={invoice.status === "POSTED" ? "Posted" : "Rejected"} isNew={justPosted} />
          )}
        </PageImage>
        <div className="mt-3 flex items-center justify-between gap-4 text-sm text-soft">
          <span>Sample invoice from a fictional company</span>
          <a
            href={invoice.document.original}
            download
            className="inline-flex min-h-6 items-center gap-1.5 rounded-sm font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
          >
            <Download aria-hidden className="size-4" />
            Original {invoice.document.original.endsWith(".pdf") ? "PDF" : "scan"}
          </a>
        </div>
      </div>
    </div>
  );
}

/** Fixed colours, because the page is white paper in both themes. */
function boxLook(isFocused: boolean, isProblem: boolean): string {
  if (isFocused && isProblem) return "z-10 bg-[#b3261e]/16 shadow-[0_0_0_3px_#b3261e,0_6px_20px_-4px_rgb(179_38_30/0.5)]";
  if (isFocused) return "z-10 bg-[#1b3fab]/14 shadow-[0_0_0_3px_#1b3fab,0_6px_20px_-4px_rgb(27_63_171/0.5)]";
  if (isProblem) return "bg-[#b3261e]/10 shadow-[0_0_0_2px_#b3261e] hover:bg-[#b3261e]/20";
  return "shadow-[0_0_0_1px_rgb(27_63_171/0.28)] hover:bg-[#1b3fab]/12 hover:shadow-[0_0_0_2px_#1b3fab]";
}

function Stamp({ text, isNew }: { text: string; isNew: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute bottom-[32%] left-[12%] -rotate-9 rounded-[6px] border-[5px] px-5 py-1 text-3xl font-extrabold tracking-wide mix-blend-multiply max-sm:text-xl ${text === "Posted" ? "border-[#1b3fab] text-[#1b3fab]" : "border-[#b3261e] text-[#b3261e]"} ${isNew ? "animate-stamp" : ""}`}
    >
      {text}
    </span>
  );
}
