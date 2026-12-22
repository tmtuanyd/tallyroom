"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { resetWorkspace } from "@/contracts/workspace";
import { call } from "@/features/api";

export function ResetButton() {
  const router = useRouter();
  const queries = useQueryClient();
  const reset = useMutation({
    mutationFn: () => call(resetWorkspace, { params: {}, input: {} }),
    onSuccess: () => {
      queries.clear();
      router.push("/");
      router.refresh();
    },
  });
  return (
    <button
      type="button"
      disabled={reset.isPending}
      onClick={() => reset.mutate()}
      className="rounded-sm font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink disabled:text-faint"
    >
      {reset.isPending ? "Starting over…" : reset.isError ? reset.error.message : "Start over"}
    </button>
  );
}
