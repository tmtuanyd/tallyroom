import { Download } from "lucide-react";
import Link from "next/link";
import type { AccountingMode } from "@/contracts/workspace";
import { formatDate, formatMoney } from "@/domain/format";
import type { Currency } from "@/domain/types";
import { AccountingModePicker } from "@/features/accounting/mode-picker";
import { buttonClass } from "@/features/ui/button";
import { PageBody, PageHeading } from "@/features/ui/page-heading";
import { Time } from "@/features/ui/time";

export interface LedgerRow {
  id: string;
  /** Null for bills that were there before this app. */
  invoiceId: string | null;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  currency: Currency;
  grossMinor: number;
  externalId: string;
}

export interface AccountingLog {
  bills: number;
  requests: { id: string; idempotencyKey: string; result: string; receivedAt: string }[];
}

export function Ledger({ bills, log, mode }: { bills: LedgerRow[]; log: AccountingLog; mode: AccountingMode }) {
  const posted = bills.filter(({ invoiceId }) => invoiceId !== null);
  return (
    <PageBody>
      <PageHeading
        title="Ledger"
        lead="Bills on record. The agent checks new invoices against these, so a second copy is caught."
        action={
          posted.length > 0 && (
            <a href="/api/ledger/export" download className={buttonClass("secondary")}>
              <Download aria-hidden className="size-4" /> Export journal as CSV
            </a>
          )
        }
      />
      <div className="grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0">
          <BillTable title="Posted from here" bills={posted} empty="Nothing yet. Approve an invoice and it appears here." />
          <BillTable title="Already on record" bills={bills.filter(({ invoiceId }) => invoiceId === null)} empty="No earlier bills." />
        </div>
        <section aria-labelledby="accounting-title">
          <h2 id="accounting-title" className="mb-3 text-lg">
            What the accounting system saw
          </h2>
          <AccountingModePicker mode={mode} />
          <p className="mt-4 text-soft">
            <span className="figures font-semibold text-ink">
              {log.requests.length} {log.requests.length === 1 ? "request" : "requests"}, {log.bills} {log.bills === 1 ? "bill" : "bills"} saved.
            </span>{" "}
            Requests with the same key never add a second bill.
          </p>
          <ol className="mt-3">
            {log.requests.map(({ id, idempotencyKey, result, receivedAt }) => (
              <li key={id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-t border-line py-2.5">
                <span className="font-medium first-letter:uppercase">{result}</span>
                <span className="text-sm text-faint">
                  <Time at={receivedAt} withDate={false} />
                </span>
                <code className="truncate text-xs text-faint" title={idempotencyKey}>
                  {idempotencyKey}
                </code>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </PageBody>
  );
}

function BillTable({ title, bills, empty }: { title: string; bills: LedgerRow[]; empty: string }) {
  return (
    <section aria-label={title} className="mb-10">
      <h2 className="mb-2 flex items-baseline gap-2 text-lg">
        {title} <span className="figures text-base font-normal text-faint">{bills.length}</span>
      </h2>
      {bills.length === 0 ? (
        <p className="border-t border-line py-4 text-soft">{empty}</p>
      ) : (
        <table className="figures w-full table-fixed">
          <thead className="text-left text-sm text-soft">
            <tr className="border-b border-line-strong">
              <th scope="col" className="py-2 font-medium">
                Supplier
              </th>
              <th scope="col" className="w-32 py-2 font-medium max-sm:hidden">
                Date
              </th>
              <th scope="col" className="w-52 py-2 font-medium max-md:hidden">
                Accounting ID
              </th>
              <th scope="col" className="w-32 py-2 text-right font-medium">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {bills.map(({ id, invoiceId, supplierName, invoiceNumber, invoiceDate, currency, grossMinor, externalId }) => (
              <tr key={id} className="border-b border-line">
                <td className="py-2.5 pr-4">
                  {invoiceId ? (
                    <Link href={`/invoices/${invoiceId}`} className="font-semibold underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                      {supplierName}
                    </Link>
                  ) : (
                    <span className="font-medium">{supplierName}</span>
                  )}
                  <span className="block text-sm text-soft">{invoiceNumber}</span>
                </td>
                <td className="py-2.5 pr-4 text-soft max-sm:hidden">{formatDate(invoiceDate)}</td>
                <td className="py-2.5 pr-4 text-soft max-md:hidden">{externalId}</td>
                <td className="py-2.5 text-right font-semibold">{formatMoney(grossMinor, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
