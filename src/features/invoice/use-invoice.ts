"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type { Contract } from "@/contracts/contract";
import {
  clearFinding,
  correctField,
  getInvoice,
  messageSupplier,
  postInvoice,
  rejectInvoice,
  type InvoiceDetail,
} from "@/contracts/invoice";
import { ApiError, call } from "@/features/api";

const keyOf = (id: string) => ["invoice", id] as const;

/** An answer that left the server before a newer one must not replace it. */
export function newest(current: unknown, incoming: unknown): unknown {
  const shown = current as InvoiceDetail | undefined;
  const next = incoming as InvoiceDetail;
  return shown && shown.version > next.version ? shown : next;
}

/** `pollEvery` is for work this page started but does not hear about, such as posting attempts. */
export function useInvoice(initial: InvoiceDetail, { pollEvery }: { pollEvery: number | false }) {
  const { data } = useQuery({
    queryKey: keyOf(initial.id),
    queryFn: ({ signal }) => call(getInvoice, { params: { id: initial.id }, input: {}, signal }),
    initialData: initial,
    structuralSharing: newest,
    refetchInterval: ({ state }) => {
      // Also follows work that is going on in another tab, or was before a reload.
      const isBusyElsewhere = state.data?.status === "READING" || state.data?.status === "POSTING";
      return pollEvery || (isBusyElsewhere ? 500 : false);
    },
  });
  return data;
}

type InvoiceContract<Input extends z.ZodType> = Contract<(typeof getInvoice)["params"], Input, (typeof getInvoice)["output"]>;

/**
 * One change to an invoice. Changes to the same invoice wait for each other, and
 * each sends the version that is current when it starts, not when it was clicked.
 * What the person typed is shown from `variables` while it is pending, so the
 * cache only ever holds answers from the server and a failure needs no undo.
 */
function useChange<Input extends z.ZodType, Variables>(
  id: string,
  contract: InvoiceContract<Input>,
  toInput: (variables: Variables, version: number) => z.infer<Input>,
) {
  const queries = useQueryClient();
  return useMutation({
    scope: { id: `invoice-${id}` },
    mutationFn: (variables: Variables) => call(contract, { params: { id }, input: toInput(variables, shownInvoice(queries, id).version) }),
    onSuccess: (detail) => queries.setQueryData(keyOf(id), detail),
    onError: (error) => {
      // Somebody else changed it: show what it looks like now.
      if (error instanceof ApiError && error.code === "conflict") void queries.invalidateQueries({ queryKey: keyOf(id) });
    },
  });
}

function shownInvoice(queries: QueryClient, id: string): InvoiceDetail {
  const detail = queries.getQueryData<InvoiceDetail>(keyOf(id));
  if (!detail) throw new Error("The invoice is not loaded");
  return detail;
}

type Without<C extends { input: z.ZodType }> = Omit<z.infer<C["input"]>, "version">;

export const useCorrection = (id: string) =>
  useChange(id, correctField, (input: Without<typeof correctField>, version) => ({ version, ...input }));
export const useClearance = (id: string) =>
  useChange(id, clearFinding, (input: Without<typeof clearFinding>, version) => ({ version, ...input }));
export const useRejection = (id: string) =>
  useChange(id, rejectInvoice, (input: Without<typeof rejectInvoice>, version) => ({ version, ...input }));
export const useSupplierMessage = (id: string) =>
  useChange(id, messageSupplier, (input: Without<typeof messageSupplier>, version) => ({ version, ...input }));
export const usePosting = (id: string) => useChange(id, postInvoice, (_: void, version) => ({ version }));
