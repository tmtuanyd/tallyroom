"use client";

import { Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CORRECTABLE_FIELDS, LINE_FIGURES, targetName, type CorrectionTarget, type InvoiceDetail } from "@/contracts/invoice";
import { formatDate, formatMoney, formatPrice } from "@/domain/format";
import { toMinor } from "@/domain/decimal";
import { CURRENCIES, HEADER_FIELDS, type Currency, type Extraction, type HeaderField } from "@/domain/types";
import { Button } from "@/features/ui/button";
import { ErrorNote } from "@/features/ui/notice";
import { PageCrop } from "@/features/ui/page-crop";
import { FIELD_LABELS, FIGURE_LABELS } from "./labels";
import type { Place } from "./places";
import { useCorrection } from "./use-invoice";

type Correctable = (typeof CORRECTABLE_FIELDS)[number];
const isCorrectable = (field: HeaderField): field is Correctable => (CORRECTABLE_FIELDS as HeaderField[]).includes(field);

export function FieldsView({
  invoice,
  extraction,
  canEdit,
  focus,
  onFocus,
}: {
  invoice: InvoiceDetail;
  extraction: Extraction;
  canEdit: boolean;
  focus: Place[];
  onFocus(places: Place[]): void;
}) {
  const { header, lines } = extraction;
  const currency = header.currency.value ?? "GBP";
  const panel = useRef<HTMLDivElement>(null);
  // Opened from a finding: start on the value it was about.
  useEffect(() => {
    if (focus[0]) panel.current?.querySelector<HTMLElement>(`[data-field^="${CSS.escape(focus[0])}"]`)?.focus();
    // Only on arrival. Afterwards focus moves from here to the page, not back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const correctionOf = (name: string) => invoice.corrections.findLast(({ field }) => field === name);

  return (
    <div ref={panel} className="py-5">
      <p className="mb-3 max-w-[60ch] text-soft">
        {canEdit ? "Select a value to see where it was read. Press Enter to correct it, and every check runs again." : "Select a value to see where it was read."}
      </p>
      <dl className="divide-y divide-line border-y border-line">
        {HEADER_FIELDS.map((field) => {
          const { value, box, confidence } = header[field];
          const isFocused = focus.includes(field);
          return (
            <div key={field} className={`grid grid-cols-[8.5rem_minmax(0,1fr)] items-start gap-x-3 px-1 py-1 sm:grid-cols-[11rem_minmax(0,1fr)] ${isFocused ? "bg-carbon-wash" : ""}`}>
              <dt className="py-2 text-soft">{FIELD_LABELS[field]}</dt>
              <dd className="min-w-0">
                <Value
                  invoiceId={invoice.id}
                  target={isCorrectable(field) ? { header: field } : null}
                  name={field}
                  label={FIELD_LABELS[field]}
                  value={value}
                  shown={showHeader(field, value, currency)}
                  isUnsure={confidence === "low"}
                  correctedFrom={correctionOf(field)?.from}
                  canEdit={canEdit}
                  onFocus={() => onFocus([field])}
                />
                {isFocused && box && (
                  <div className="px-2 pb-2 lg:hidden">
                    <PageCrop src={invoice.document.page} box={box} />
                  </div>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <h2 className="mt-7 mb-1 text-lg">Lines</h2>
      <ol className="divide-y divide-line border-y border-line">
        {lines.map((line, index) => {
          const place = `line-${index + 1}`;
          const isFocused = focus.includes(place);
          return (
            <li key={place} className={`px-1 py-3 ${isFocused ? "bg-carbon-wash" : ""}`}>
              <h3 className="px-2 text-base font-semibold">
                <span className="figures mr-2 font-normal text-faint">{index + 1}</span>
                {line.description}
              </h3>
              <dl className="mt-1 grid grid-cols-2 gap-x-2 sm:grid-cols-4">
                {LINE_FIGURES.map((figure) => {
                  const target = { line: index + 1, figure };
                  return (
                    <div key={figure} className="min-w-0">
                      <dt className="px-2 text-sm text-soft">{FIGURE_LABELS[figure]}</dt>
                      <dd>
                        <Value
                          invoiceId={invoice.id}
                          target={target}
                          name={targetName(target)}
                          label={`${FIGURE_LABELS[figure]}, line ${index + 1}`}
                          value={line[figure]}
                          shown={showFigure(figure, line[figure], currency)}
                          isUnsure={line.confidence === "low"}
                          correctedFrom={correctionOf(targetName(target))?.from}
                          canEdit={canEdit}
                          onFocus={() => onFocus([place])}
                        />
                      </dd>
                    </div>
                  );
                })}
              </dl>
              {isFocused && (
                <div className="px-2 pt-1 lg:hidden">
                  <PageCrop src={invoice.document.page} box={line.box} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * One value. While a correction is on its way the new value shows in place; if
 * the server refuses, the old one is back and the editor says why.
 */
function Value({
  invoiceId,
  target,
  name,
  label,
  value,
  shown,
  isUnsure,
  correctedFrom,
  canEdit,
  onFocus,
}: {
  invoiceId: string;
  /** Null for values that identify a record the agent linked. */
  target: CorrectionTarget | null;
  name: string;
  label: string;
  value: string | null;
  shown: string;
  isUnsure: boolean;
  correctedFrom: string | null | undefined;
  canEdit: boolean;
  onFocus(): void;
}) {
  const correction = useCorrection(invoiceId);
  const [draft, setDraft] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const isEditable = canEdit && target !== null;

  function close() {
    setDraft(null);
    correction.reset();
    // The editor is gone, so the keyboard goes back to where it came from.
    requestAnimationFrame(() => button.current?.focus());
  }

  if (draft !== null && target && (!correction.isPending || correction.isError)) {
    return (
      <form
        className="grid gap-2 p-1"
        onKeyDown={(event) => event.key === "Escape" && close()}
        onSubmit={(event) => {
          event.preventDefault();
          if (draft === value) return close();
          correction.mutate({ target, value: draft }, { onSuccess: close });
        }}
      >
        <Editor name={name} label={label} value={draft} isInvalid={correction.isError} onChange={setDraft} />
        {correction.isError && <ErrorNote>{correction.error.message}</ErrorNote>}
        <div className="flex gap-1">
          <Button look="primary" type="submit" className="px-3!" disabled={!draft.trim()}>
            Save
          </Button>
          <Button look="quiet" className="px-3!" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }
  return (
    <button
      ref={button}
      type="button"
      data-stop
      data-field={name}
      aria-label={`${label}: ${shown}${isEditable ? ". Correct this value" : ""}`}
      onFocus={onFocus}
      onPointerEnter={onFocus}
      onClick={() => isEditable && setDraft(value ?? "")}
      className={`group flex w-full scroll-my-28 items-start gap-2 rounded-control px-2 py-2 text-left -outline-offset-2 ${isEditable ? "hover:bg-sheet hover:shadow-[inset_0_0_0_1px_var(--line-strong)]" : "cursor-default"}`}
    >
      <span className="min-w-0 flex-1">
        <span className={`figures [overflow-wrap:anywhere] ${value === null ? "text-faint" : "font-semibold"}`}>
          {correction.isPending ? draft : shown}
        </span>
        {correction.isPending && <span className="block text-sm text-carbon">Checking again…</span>}
        {isUnsure && !correction.isPending && <span className="block text-sm font-medium text-wait">Hard to read, please check</span>}
        {correctedFrom !== undefined && !correction.isPending && <span className="block text-sm text-soft">Was {correctedFrom ?? "empty"}</span>}
      </span>
      {isEditable && <Pencil aria-hidden className="mt-1 size-3.5 shrink-0 text-faint opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 max-lg:opacity-100" />}
    </button>
  );
}

function Editor({ name, label, value, isInvalid, onChange }: { name: string; label: string; value: string; isInvalid: boolean; onChange(value: string): void }) {
  const shared = { autoFocus: true, "aria-label": label, "aria-invalid": isInvalid, value, className: "field figures scroll-my-40" };
  if (name === "currency") {
    return (
      <select {...shared} onChange={(event) => onChange(event.target.value)}>
        {CURRENCIES.map((currency) => (
          <option key={currency}>{currency}</option>
        ))}
      </select>
    );
  }
  const isDate = name === "invoiceDate" || name === "dueDate";
  const isText = name === "invoiceNumber" || name === "supplierVatNumber" || name === "bankAccount";
  return (
    <input
      {...shared}
      type={isDate ? "date" : "text"}
      inputMode={isDate || isText ? undefined : "decimal"}
      autoComplete="off"
      maxLength={60}
      onFocus={(event) => event.target.select()}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function showHeader(field: HeaderField, value: string | null, currency: Currency): string {
  if (value === null) return "Not on the invoice";
  if (field === "invoiceDate" || field === "dueDate") return formatDate(value);
  if (field === "netTotal" || field === "taxTotal" || field === "grossTotal") return formatMoney(toMinor(value), currency);
  return value;
}

function showFigure(figure: (typeof LINE_FIGURES)[number], value: string, currency: Currency): string {
  if (figure === "quantity") return value;
  if (figure === "taxRate") return `${value}%`;
  return figure === "unitPrice" ? formatPrice(value, currency) : formatMoney(toMinor(value), currency);
}
