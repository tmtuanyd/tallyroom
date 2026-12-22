import { exportLedger } from "@/contracts/workspace";
import { journalCsv, listBills } from "@/server/ledger";
import { route } from "@/server/route";

export const GET = route(exportLedger, async ({ workspace }) => {
  const csv = journalCsv(await listBills(workspace));
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="tallyroom-journal.csv"' },
  });
});
