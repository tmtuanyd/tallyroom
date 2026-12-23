"use client";

import { ChevronRight, CircleAlert, LoaderCircle, Play } from "lucide-react";
import type { Run, Step } from "@/contracts/invoice";
import type { Extraction } from "@/domain/types";
import { Button, Key } from "@/features/ui/button";
import { ErrorNote } from "@/features/ui/notice";
import { describeStep, DOING, placesOfStep } from "./describe-step";
import type { Place } from "./places";

export function StepsView({
  run,
  current,
  notice,
  error,
  isReading,
  extraction,
  hasCorrections,
  onRead,
  onFocus,
}: {
  run: Run | null;
  current: string | null;
  notice: string | null;
  error: string | null;
  isReading: boolean;
  extraction: Extraction | null;
  hasCorrections: boolean;
  /** Null when the invoice is closed, or being read already. */
  onRead: (() => void) | null;
  onFocus(places: Place[]): void;
}) {
  return (
    <div>
      {run && <Provenance run={run} />}
      {notice && <p className="mt-3 rounded-control bg-wait-wash px-3.5 py-2.5 text-wait">{notice}</p>}
      <ol className="mt-5" aria-label="What the agent did">
        {run?.steps.map((step) => (
          <StepRow key={step.index} step={step} onFocus={() => onFocus(placesOfStep(step.tool, extraction))} />
        ))}
        {isReading && (
          <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 pb-5">
            <LoaderCircle aria-hidden className="mt-2 size-6 animate-spin text-carbon" />
            <p className="px-2.5 py-2 font-semibold text-carbon">{current ? DOING[current] : "Deciding what to do next"}…</p>
          </li>
        )}
      </ol>
      {error && <ErrorNote>{error}</ErrorNote>}
      {onRead && !isReading && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-5">
          <Button look="secondary" onClick={onRead}>
            <Play aria-hidden className="size-4" />
            {run?.mode === "recorded" ? "Replay from the start" : "Read it again"} <Key>R</Key>
          </Button>
          {hasCorrections && <p className="text-sm text-soft">This replaces the corrections you made.</p>}
        </div>
      )}
    </div>
  );
}

/** A replay is always called one, with the figures of the run it came from. */
function Provenance({ run }: { run: Run }) {
  const { mode, model, metrics } = run;
  const seconds = metrics && (metrics.durationMs / 1000).toFixed(1);
  return (
    <div className="rounded-control bg-sunk px-4 py-3">
      <p className="font-semibold">{mode === "recorded" ? "Recorded run" : "Live run"}</p>
      <p className="mt-0.5 text-sm text-soft">
        {mode === "recorded"
          ? "The model’s answers were recorded from a real run and play back faster than it was. The tools run again, on your copy of the data."
          : "The model is answering now."}{" "}
        <span className="figures">
          {model}
          {metrics && `, ${seconds} s and about $${metrics.costUsd.toFixed(2)} ${mode === "recorded" ? "when recorded" : ""}`}
        </span>
      </p>
    </div>
  );
}

function StepRow({ step, onFocus }: { step: Step; onFocus: () => void }) {
  const { title, result, isProblem } = describeStep(step);
  return (
    <li className="relative grid animate-arrive grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 pb-1 before:absolute before:top-7 before:bottom-0 before:left-3 before:w-px before:bg-line-strong last:before:hidden">
      <span aria-hidden className="mt-2">
        {isProblem ? (
          <CircleAlert className="size-6 fill-wait-wash text-wait" strokeWidth={2} />
        ) : (
          <span className="figures grid size-6 place-items-center rounded-full bg-carbon-wash text-xs font-bold text-carbon">{step.index + 1}</span>
        )}
      </span>
      <details className="group min-w-0">
        <summary
          data-stop
          onFocus={onFocus}
          onClick={onFocus}
          className="flex list-none items-start gap-2 rounded-control px-2.5 py-2 transition-colors hover:bg-sunk"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{title}</span>
            <span className={`block ${isProblem ? "text-wait" : "text-soft"}`}>{result}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-1 text-sm text-faint">
            <code className="font-sans max-sm:hidden">{step.tool}</code>
            <ChevronRight aria-hidden className="size-4 transition-transform group-open:rotate-90" />
          </span>
        </summary>
        <div className="mb-3 grid gap-3 px-2.5 pt-1">
          <Raw title="Asked with" data={step.input} />
          <Raw title={`Answered in ${step.durationMs} ms`} data={step.output} />
        </div>
      </details>
    </li>
  );
}

function Raw({ title, data }: { title: string; data: Step["input"] }) {
  const isEmpty = Object.keys(data).length === 0;
  return (
    <div>
      <h4 className="text-sm font-medium text-soft">{title}</h4>
      <pre
        // Long answers scroll, and a keyboard has to be able to reach them.
        tabIndex={0}
        className="mt-1 max-h-72 overflow-auto rounded-control bg-sunk p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]"
      >
        {isEmpty ? "Nothing" : compactJson(data)}
      </pre>
    </div>
  );
}

/** Indented JSON, with short lists such as pixel boxes kept on one line. */
function compactJson(data: unknown): string {
  return JSON.stringify(data, null, 2).replace(/\[\s+([\d,\s.-]+?)\s+\]/g, (_, numbers: string) => `[${numbers.replace(/\s+/g, " ")}]`);
}
