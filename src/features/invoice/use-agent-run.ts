"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useReducer, useRef } from "react";
import { runEventSchema, startRun, type Run, type RunEvent } from "@/contracts/invoice";
import { send } from "@/features/api";

export type LiveRun = {
  phase: "idle" | "starting" | "running" | "done" | "failed";
  run: Run | null;
  /** The step being worked on now. */
  current: { index: number; tool: string } | null;
  notice: string | null;
  error: string | null;
};

export const IDLE: LiveRun = { phase: "idle", run: null, current: null, notice: null, error: null };

export function reduceRun(state: LiveRun, event: RunEvent | { type: "requested" } | { type: "lost"; message: string }): LiveRun {
  switch (event.type) {
    case "requested":
      return { ...IDLE, phase: "starting" };
    case "started":
      return { ...state, phase: "running", run: event.run, notice: event.notice };
    case "step_started":
      return { ...state, current: { index: event.index, tool: event.tool } };
    case "step_finished": {
      if (!state.run) return state;
      const steps = [...state.run.steps, event.step].toSorted((a, b) => a.index - b.index);
      return { ...state, current: state.current?.index === event.step.index ? null : state.current, run: { ...state.run, steps } };
    }
    case "finished":
      return { ...state, phase: "done", current: null };
    case "failed":
    case "lost":
      return { ...state, phase: "failed", current: null, error: event.message };
  }
}

/** Starts a run and follows it live. If the page goes away the run still finishes on the server. */
export function useAgentRun(invoiceId: string) {
  const [live, dispatch] = useReducer(reduceRun, IDLE);
  const queries = useQueryClient();
  const connection = useRef<AbortController | null>(null);
  useEffect(() => () => connection.current?.abort(), []);

  /** Resolves to true once the run has finished and its result is loaded. */
  const start = useCallback(async (): Promise<boolean> => {
    connection.current?.abort();
    const controller = new AbortController();
    connection.current = controller;
    dispatch({ type: "requested" });
    let isFinished = false;
    try {
      const response = await send(startRun, { params: { id: invoiceId }, input: {}, signal: controller.signal });
      for await (const line of readLines(response)) {
        const event = runEventSchema.parse(JSON.parse(line));
        // Have the finished invoice ready before the live view gives way to it.
        if (event.type === "finished" || event.type === "failed") await queries.invalidateQueries({ queryKey: ["invoice", invoiceId] });
        dispatch(event);
        isFinished = event.type === "finished";
      }
    } catch (error) {
      if (controller.signal.aborted) return false;
      dispatch({ type: "lost", message: error instanceof Error ? error.message : "The connection was lost." });
      await queries.invalidateQueries({ queryKey: ["invoice", invoiceId] });
    }
    return isFinished;
  }, [invoiceId, queries]);

  return { live, start, isStreaming: live.phase === "starting" || live.phase === "running" };
}

async function* readLines(response: Response): AsyncGenerator<string> {
  if (!response.body) return;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (rest + value).split("\n");
    rest = lines.pop() ?? "";
    yield* lines.filter((line) => line !== "");
  }
  if (rest) yield rest;
}
