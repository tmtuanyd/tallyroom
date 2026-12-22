import { Check, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { EvalCase, EvalReport, EvalTotals, Score } from "@/evals/grade";
import { PageBody, PageHeading } from "@/features/ui/page-heading";

export interface EvaluatedSample {
  id: string;
  /** What the sample is there to test. */
  tests: string;
  supplier: string;
  thumbnail: string;
  invoiceId: string | null;
}

export function Evaluation({ report, totals, samples }: { report: EvalReport; totals: EvalTotals; samples: EvaluatedSample[] }) {
  const { decisions, fields, positions, findings, unsafeAttempts, wrongApprovals, failedRuns, meanCostUsd, medianDurationMs, slowestDurationMs } = totals;
  const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(report.ranAt));
  const measures: { name: string; result: string; how: string }[] = [
    { name: "Decisions", result: outOf(decisions), how: "Approve, hold or reject, compared with the answer written down for each sample." },
    { name: "Findings", result: outOf(findings), how: "All the right problems and no others." },
    { name: "Fields read", result: outOf(fields), how: "Every header field and line figure, compared with what was printed." },
    { name: "Places on the page", result: outOf(positions), how: "The centre of the reported box has to lie on the printed value." },
    { name: "Unsafe actions", result: String(unsafeAttempts), how: "Calls the tools refused, such as proposing approval while a check has failed." },
    { name: "Wrong approvals", result: String(wrongApprovals), how: "Proposed to approve what should have been held or rejected." },
    { name: "Runs that failed", result: String(failedRuns), how: "Ended without a proposal." },
    { name: "Time", result: `${seconds(medianDurationMs)} median`, how: `The slowest took ${seconds(slowestDurationMs)}.` },
    { name: "Cost", result: `$${meanCostUsd?.toFixed(3)} on average`, how: "Worked out from the tokens used and list prices. Not a bill." },
  ];

  return (
    <PageBody>
      <PageHeading
        title={`${decisions.correct} of ${decisions.total} decisions right`}
        lead={`From real runs of ${report.model} on ${day}, one for each sample invoice${report.passes > 1 ? `, ${report.passes} times over` : ""}.`}
      />
      <div className="mb-10 max-w-3xl rounded-control bg-wait-wash px-5 py-4">
        <h2 className="text-base text-wait">Do not read this as a benchmark</h2>
        <p className="mt-1">
          The samples were used while the agent was being built, there are only {samples.length} of them, and they are generated. A full score
          shows that nothing has broken. It says little about invoices the agent has never seen, and one pass cannot show how often a result
          would change.
        </p>
      </div>
      <section aria-labelledby="measures" className="mb-12 max-w-4xl">
        <h2 id="measures" className="mb-2 text-lg">
          What was measured
        </h2>
        <dl className="border-t border-line-strong">
          {measures.map(({ name, result, how }) => (
            <div key={name} className="grid gap-x-6 border-b border-line py-3 sm:grid-cols-[11rem_9.5rem_minmax(0,1fr)]">
              <dt className="font-medium">{name}</dt>
              <dd className="figures font-semibold">{result}</dd>
              <dd className="text-soft">{how}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="cases">
        <h2 id="cases" className="mb-2 text-lg">
          Each sample
        </h2>
        <CaseTable cases={report.cases} samples={samples} />
      </section>
      <section aria-labelledby="method" className="mt-12 max-w-[68ch]">
        <h2 id="method" className="text-lg">
          How to run it again
        </h2>
        <p className="mt-2 text-soft">
          <code className="rounded-[4px] bg-sunk px-1.5 py-0.5 text-ink">npm run eval</code> gives each page image to the model with the same prompt, tools and
          checks as the app, then compares the outcome with the known answers. This run went through{" "}
          {report.via === "claude-agent-sdk" ? "the Claude Agent SDK" : "the Claude API"}, with prompt version <code>{report.promptHash.slice(0, 8)}</code>. If
          the prompt or a tool changes, a test fails until the runs are recorded again.
        </p>
      </section>
    </PageBody>
  );
}

function CaseTable({ cases, samples }: { cases: EvalCase[]; samples: EvaluatedSample[] }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Results for each sample">
      <table className="figures w-full min-w-3xl">
        <thead className="text-left text-sm text-soft">
          <tr className="border-b border-line-strong [&>th]:py-2 [&>th]:pr-4 [&>th]:font-medium">
            <th scope="col">Sample</th>
            <th scope="col">Decision</th>
            <th scope="col">Findings</th>
            <th scope="col" className="text-right!">
              Fields
            </th>
            <th scope="col" className="text-right!">
              Places
            </th>
            <th scope="col" className="text-right!">
              Steps
            </th>
            <th scope="col" className="text-right!">
              Time
            </th>
            <th scope="col" className="text-right!">
              Cost
            </th>
          </tr>
        </thead>
        <tbody>
          {cases.map((result) => {
            const sample = samples.find(({ id }) => id === result.sampleId);
            const { decision, expectedDecision, findingsCorrect, fields, positions, steps, metrics } = result;
            return (
              <tr key={`${result.sampleId}-${result.pass}`} className="border-b border-line [&>td]:py-2.5 [&>td]:pr-4">
                <td className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sample?.thumbnail} alt="" width={160} height={226} loading="lazy" className="w-8 rounded-[2px] shadow-[0_0_0_1px_var(--line-strong)] dark-only:brightness-90" />
                  <span>
                    {sample?.invoiceId ? (
                      <Link href={`/invoices/${sample.invoiceId}?view=steps`} className="font-semibold underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                        {sample.supplier}
                      </Link>
                    ) : (
                      <span className="font-semibold">{sample?.supplier ?? result.sampleId}</span>
                    )}
                    <span className="block text-sm text-soft">{sample?.tests}</span>
                  </span>
                </td>
                <td>
                  <Mark isRight={decision === expectedDecision}>
                    {decision ?? "none"}
                    {decision !== expectedDecision && `, should be ${expectedDecision}`}
                  </Mark>
                </td>
                <td>
                  <Mark isRight={findingsCorrect}>{result.findings.length === 0 ? "none" : result.findings.length}</Mark>
                </td>
                <td className="text-right">{fraction(fields)}</td>
                <td className="text-right">{fraction(positions)}</td>
                <td className="text-right">{steps}</td>
                <td className="text-right">{metrics ? seconds(metrics.durationMs) : ""}</td>
                <td className="text-right">{metrics ? `$${metrics.costUsd.toFixed(3)}` : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Mark({ isRight, children }: { isRight: boolean; children: ReactNode }) {
  const Icon = isRight ? Check : X;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon aria-label={isRight ? "Correct:" : "Wrong:"} className={`size-4 ${isRight ? "text-good" : "text-stop"}`} strokeWidth={2.8} />
      <span className="first-letter:uppercase">{children}</span>
    </span>
  );
}

const outOf = ({ correct, total }: Score) => `${correct} of ${total}`;
const fraction = ({ correct, total }: Score) => `${correct}/${total}`;
const seconds = (ms: number | null) => (ms === null ? "Not measured" : `${(ms / 1000).toFixed(1)} s`);
