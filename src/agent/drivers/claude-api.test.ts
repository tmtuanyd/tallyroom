import { createServer, type Server } from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, expect, it } from "vitest";
import { z } from "zod";
import { ClaudeApiDriver } from "./claude-api";

/**
 * Speaks the streaming Messages protocol over real HTTP, so the SDK, its stream
 * parser and our loop all run. What it cannot show is how a real model behaves.
 */
let server: Server | null = null;
afterEach(() => server?.close());

type Turn = { stop: string; blocks: { id: string; name: string; input: unknown }[] };

async function serve(turns: Turn[]) {
  const requests: { messages: { role: string; content: unknown }[]; [key: string]: unknown }[] = [];
  server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    requests.push(JSON.parse(Buffer.concat(chunks).toString()));
    const turn = turns[requests.length - 1];
    if (!turn) throw new Error("More requests than turns");
    response.writeHead(200, { "content-type": "text/event-stream" });
    const send = (event: { type: string }) => response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    const usage = { input_tokens: 100, output_tokens: 1, cache_read_input_tokens: 50, cache_creation_input_tokens: 0 };
    send({ type: "message_start", message: { id: "msg", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage } } as { type: string });
    turn.blocks.forEach(({ id, name, input }, index) => {
      send({ type: "content_block_start", index, content_block: { type: "tool_use", id, name, input: {} } } as { type: string });
      send({ type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } } as { type: string });
      send({ type: "content_block_stop", index } as { type: string });
    });
    send({ type: "message_delta", delta: { stop_reason: turn.stop, stop_sequence: null }, usage: { output_tokens: 20 } } as { type: string });
    send({ type: "message_stop" });
    response.end();
  });
  await new Promise<void>((ready) => server?.listen(0, "127.0.0.1", ready));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { requests, driver: new ClaudeApiDriver(new Anthropic({ apiKey: "test", baseURL: `http://127.0.0.1:${port}`, maxRetries: 0 })) };
}

const task = {
  system: "system",
  prompt: "prompt",
  tools: [{ name: "look", title: "Look", description: "Look", input: z.object({ at: z.string() }) }],
  signal: new AbortController().signal,
};

it("runs parallel calls, returns their results in one message and adds up usage", async () => {
  const { driver, requests } = await serve([
    { stop: "tool_use", blocks: [{ id: "a", name: "look", input: { at: "1" } }, { id: "b", name: "look", input: { at: "2" } }] },
    { stop: "end_turn", blocks: [] },
  ]);
  const { usage } = await driver.drive({
    ...task,
    callTool: async (_name, input) =>
      JSON.stringify(input).includes("1") ? { ok: true, result: { data: { seen: 1 } } } : { ok: false, message: "Nothing there" },
  });
  expect(requests).toHaveLength(2);
  expect(requests[1]?.messages.map(({ role }) => role)).toEqual(["user", "assistant", "user"]);
  expect(requests[1]?.messages[2]?.content).toEqual([
    { type: "tool_result", tool_use_id: "a", content: [{ type: "text", text: '{"seen":1}' }] },
    { type: "tool_result", tool_use_id: "b", content: "Nothing there", is_error: true },
  ]);
  expect(usage).toMatchObject({ inputTokens: 200, outputTokens: 40, cacheReadTokens: 100 });
});

it.each(["max_tokens", "refusal"])("runs nothing from a turn that stopped with %s", async (stop) => {
  const { driver } = await serve([{ stop, blocks: [{ id: "a", name: "look", input: { at: "1" } }] }]);
  const called: string[] = [];
  const run = driver.drive({
    ...task,
    callTool: async (name) => {
      called.push(name);
      return { ok: true, result: { data: {} } };
    },
  });
  await expect(run).rejects.toThrow(`stopped early (${stop})`);
  expect(called).toEqual([]);
});
