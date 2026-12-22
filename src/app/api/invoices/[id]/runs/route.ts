import { after } from "next/server";
import { startRun, type RunEvent } from "@/contracts/invoice";
import { route } from "@/server/route";
import { startAgentRun } from "@/server/runs";

export const maxDuration = 300;

export const POST = route(startRun, async ({ workspace, params, log }) => {
  const encoder = new TextEncoder();
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(undefined, { highWaterMark: 64 });
  const writer = writable.getWriter();
  let isListening = true;
  const emit = (event: RunEvent) => {
    if (!isListening) return;
    // The visitor may leave at any time. The run goes on, and its steps are in the database.
    writer.write(encoder.encode(`${JSON.stringify(event)}\n`)).catch(() => {
      isListening = false;
    });
  };
  const { finished } = await startAgentRun(workspace, params.id, emit, log);
  const closed = finished.finally(() => writer.close().catch(() => {}));
  // Keeps a serverless function alive until the run has ended.
  after(() => closed);
  return new Response(readable, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "x-accel-buffering": "no" } });
});
