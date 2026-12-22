import type { Metadata } from "next";
import { evalReportSchema, totalsOf } from "@/evals/grade";
import results from "@/evals/results.json";
import { Evaluation } from "@/features/evaluation/evaluation";
import { SAMPLE_INVOICES, sampleFiles } from "@/samples/invoices";
import { SUPPLIERS } from "@/samples/records";
import { invoiceIdsBySample } from "@/server/invoices";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Evaluation" };

const report = evalReportSchema.parse(results);
const totals = totalsOf(report.cases);

export default async function EvaluationPage() {
  const invoiceIds = await invoiceIdsBySample(await requireWorkspace());
  const samples = SAMPLE_INVOICES.map((sample) => ({
    id: sample.id,
    tests: sample.scenario,
    supplier: SUPPLIERS.find(({ id }) => id === sample.supplierId)?.name ?? sample.sender,
    thumbnail: sampleFiles(sample).thumbnail,
    invoiceId: invoiceIds.get(sample.id) ?? null,
  }));
  return <Evaluation report={report} totals={totals} samples={samples} />;
}
