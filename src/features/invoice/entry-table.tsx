import { formatMoney } from "@/domain/format";
import { BASE_CURRENCY, type Entry } from "@/domain/types";

export function EntryTable({ entry }: { entry: Entry }) {
  const amount = (minor: number) => (minor === 0 ? "" : formatMoney(minor, BASE_CURRENCY));
  return (
    <>
      <table className="figures w-full">
        <thead className="text-left text-sm text-soft">
          <tr className="border-b border-line-strong">
            <th scope="col" className="py-1.5 font-medium">
              Account
            </th>
            <th scope="col" className="w-26 py-1.5 text-right font-medium">
              Debit
            </th>
            <th scope="col" className="w-26 py-1.5 text-right font-medium">
              Credit
            </th>
          </tr>
        </thead>
        <tbody>
          {entry.lines.map(({ accountCode, accountName, debitMinor, creditMinor }) => (
            <tr key={accountCode} className="border-b border-line">
              <td className="py-2">
                <span className="mr-2 text-faint">{accountCode}</span>
                {accountName}
              </td>
              <td className="py-2 text-right">{amount(debitMinor)}</td>
              <td className="py-2 text-right">{amount(creditMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {entry.currency !== BASE_CURRENCY && (
        <p className="figures mt-2 text-sm text-soft">
          {formatMoney(entry.grossMinor, entry.currency)} at {entry.rate}, a sample rate.
        </p>
      )}
    </>
  );
}
