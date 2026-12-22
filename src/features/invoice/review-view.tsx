"use client";

import type { InvoiceDetail, ReviewFinding } from "@/contracts/invoice";
import { isOpenForReview } from "@/domain/approval";
import type { Currency, Extraction } from "@/domain/types";
import type { AccountingMode } from "@/contracts/workspace";
import { AccountingModePicker } from "@/features/accounting/mode-picker";
import { EntryTable } from "./entry-table";
import { FindingCard } from "./finding-card";
import { placesOfFinding, type Place } from "./places";
import { PostingProgress } from "./posting-progress";
import { Section } from "./section";
import { MessageDraft, SentMessages } from "./supplier-message";
import { ThreeDocuments } from "./three-documents";

export function ReviewView({
  invoice,
  extraction,
  accountingMode,
  isPosting,
  focus,
  onFocus,
  onCorrect,
}: {
  invoice: InvoiceDetail;
  extraction: Extraction;
  accountingMode: AccountingMode;
  isPosting: boolean;
  focus: Place[];
  onFocus(places: Place[]): void;
  onCorrect(places: Place[]): void;
}) {
  const { proposal, findings, entry, messages, supplier, status, posting } = invoice;
  const currency: Currency = extraction.header.currency.value ?? "GBP";
  const openCount = findings.filter(({ clearance }) => !clearance).length;
  const isClosed = !isOpenForReview(status);
  const draft = proposal?.supplierMessage;

  return (
    <div>
      {(posting !== null || isPosting) && <PostingProgress posting={posting} isWorking={isPosting || status === "POSTING"} status={status} />}
      {proposal && (
        <div className="py-6">
          <p className="mb-1 text-sm text-soft">What the agent found</p>
          <p className="max-w-[34ch] text-xl font-semibold tracking-[-0.012em] text-balance">{proposal.headline}</p>
          <p className="mt-2 max-w-[68ch] text-soft">{proposal.explanation}</p>
        </div>
      )}
      {findings.length > 0 && (
        <Section title={findingsTitle(openCount, isClosed)}>
          <ul>
            {findings.map((finding) => {
              const places = placesOfFinding(finding, extraction);
              return (
                <FindingCard
                  key={finding.key + finding.fingerprint}
                  invoiceId={invoice.id}
                  finding={finding}
                  currency={currency}
                  isFocused={isSame(places, focus) && places.length > 0}
                  onLocate={() => onFocus(places)}
                  onCorrect={() => onCorrect(correctable(finding))}
                />
              );
            })}
          </ul>
        </Section>
      )}
      <ThreeDocuments invoice={invoice} currency={currency} />
      {messages.length > 0 && <SentMessages messages={messages} />}
      {draft && supplier && messages.length === 0 && !isClosed && openCount > 0 && (
        <MessageDraft invoiceId={invoice.id} recipient={supplier.email} draft={draft} />
      )}
      {entry && status !== "REJECTED" && (
        <Section title="Ledger entry">
          <EntryTable entry={entry} />
          {status !== "POSTED" && (
            <div className="mt-5">
              <AccountingModePicker mode={accountingMode} />
            </div>
          )}
        </Section>
      )}
    </div>
  );
}

function findingsTitle(open: number, isClosed: boolean): string {
  if (isClosed) return "What was checked by a person";
  if (open === 0) return "Everything is settled";
  return open === 1 ? "One thing to settle" : `${open} things to settle`;
}

const isSame = (one: Place[], other: Place[]) => one.join() === other.join();

/** Where to start correcting. A line finding opens that line's quantity. */
function correctable({ line, fields }: ReviewFinding): Place[] {
  return line === null ? [...fields] : [`line-${line}`];
}
