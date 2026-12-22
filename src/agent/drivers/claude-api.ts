import Anthropic from "@anthropic-ai/sdk";
import { DriverError, type AgentDriver, type DriverTask, type ToolReply } from "../driver";
import { inputJsonSchema } from "../tools/tool";
import { AGENT_MODEL, type Usage } from "../usage";

type Beta = Anthropic.Beta.Messages.BetaMessageParam;

/**
 * The agent loop on the Messages API. Written out instead of using the SDK's
 * tool runner because every call has to pass our own limits, log and refusals.
 */
export class ClaudeApiDriver implements AgentDriver {
  readonly mode = "live";
  readonly model = AGENT_MODEL;

  constructor(private readonly client: Anthropic) {}

  async drive({ system, prompt, tools, callTool, signal }: DriverTask): Promise<{ usage: Usage }> {
    const definitions = tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: inputJsonSchema(tool),
      eager_input_streaming: true,
    }));
    // Append-only: the model's reasoning blocks are only valid with the exact history before them.
    const messages: Beta[] = [{ role: "user", content: prompt }];
    const usage: Usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 };

    while (true) {
      const response = await this.client.beta.messages
        .stream(
          {
            model: this.model,
            max_tokens: 32_000,
            output_config: { effort: "medium" },
            cache_control: { type: "ephemeral" },
            // If a safety classifier stops a turn by mistake, another model finishes it.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            system,
            tools: definitions,
            messages,
          },
          { signal },
        )
        .finalMessage();
      addUsage(usage, response.usage);

      if (response.stop_reason === "end_turn") return { usage };
      // Any other stop can leave a call half written. Such a call must not run.
      if (response.stop_reason !== "tool_use") throw new DriverError(`The model stopped early (${response.stop_reason}).`);

      const calls = response.content.filter((block) => block.type === "tool_use");
      const results = await Promise.all(
        calls.map(async ({ id, name, input }) => toResultBlock(id, await callTool(name, input))),
      );
      messages.push({ role: "assistant", content: response.content }, { role: "user", content: results });
    }
  }
}

function toResultBlock(id: string, reply: ToolReply): Anthropic.Beta.Messages.BetaToolResultBlockParam {
  if (!reply.ok) return { type: "tool_result", tool_use_id: id, content: reply.message, is_error: true };
  const { data, image } = reply.result;
  return {
    type: "tool_result",
    tool_use_id: id,
    content: [
      ...(image ? [{ type: "image" as const, source: { type: "base64" as const, media_type: image.mediaType, data: image.base64 } }] : []),
      { type: "text", text: JSON.stringify(data) },
    ],
  };
}

function addUsage(total: Usage, usage: Anthropic.Beta.Messages.BetaUsage): void {
  total.inputTokens += usage.input_tokens;
  total.outputTokens += usage.output_tokens;
  total.cacheReadTokens += usage.cache_read_input_tokens ?? 0;
  total.cacheWrite5mTokens += usage.cache_creation?.ephemeral_5m_input_tokens ?? 0;
  total.cacheWrite1hTokens += usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
}
