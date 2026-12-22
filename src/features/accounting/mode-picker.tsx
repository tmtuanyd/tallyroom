"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { accountingModeSchema, updateSession, type AccountingMode } from "@/contracts/workspace";
import { call } from "@/features/api";
import { ErrorNote } from "@/features/ui/notice";

const MODES: Record<AccountingMode, { label: string; does: string }> = {
  healthy: { label: "Working normally", does: "It saves the bill and answers." },
  timeout_after_save: { label: "Saves, then times out", does: "It saves the bill, but the answer never arrives. A careless retry would pay twice." },
  rate_limited: { label: "Too many requests", does: "It turns the first two requests away and says how long to wait." },
  unavailable: { label: "Down", does: "Nothing gets through. The entry stays frozen until it is posted again." },
};

/** Lets a visitor break the sample accounting system, to see what posting does about it. */
export function AccountingModePicker({ mode }: { mode: AccountingMode }) {
  const id = useId();
  const router = useRouter();
  const change = useMutation({
    mutationFn: (next: AccountingMode) => call(updateSession, { params: {}, input: { accountingMode: next } }),
    onSuccess: () => router.refresh(),
  });
  const shown = change.isPending || change.isSuccess ? change.variables : mode;
  return (
    <div className="rounded-control bg-sunk px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <label htmlFor={id} className="font-semibold">
          Sample accounting system
        </label>
        <select
          id={id}
          value={shown}
          onChange={(event) => change.mutate(accountingModeSchema.parse(event.target.value))}
          className="field w-auto min-w-52 py-2 font-medium"
        >
          {Object.entries(MODES).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-1.5 text-sm text-soft">{MODES[shown].does}</p>
      {change.isError && <ErrorNote>{change.error.message}</ErrorNote>}
    </div>
  );
}
