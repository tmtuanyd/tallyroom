import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSdkMcpServer, query, tool } from "@anthropic-ai/claude-agent-sdk";
import { DriverError, ModelUnavailableError, type AgentDriver, type DriverTask } from "../driver";
import { AGENT_MODEL, type Usage } from "../usage";

const SERVER = "tallyroom";

/**
 * Runs the same agent through a local Claude Code login. For recording and
 * evaluation on a developer's machine; the web app never imports this file.
 */
export class AgentSdkDriver implements AgentDriver {
  readonly mode = "live";
  readonly model = AGENT_MODEL;

  async drive({ system, prompt, tools, callTool, signal }: DriverTask): Promise<{ usage: Usage }> {
    const server = createSdkMcpServer({
      name: SERVER,
      version: "1.0.0",
      tools: tools.map(({ name, description, input }) =>
        tool(name, description, input.shape, async (args) => {
          const reply = await callTool(name, args);
          if (!reply.ok) return { content: [{ type: "text", text: reply.message }], isError: true };
          const { data, image } = reply.result;
          return {
            content: [
              ...(image ? [{ type: "image" as const, data: image.base64, mimeType: image.mediaType }] : []),
              { type: "text" as const, text: JSON.stringify(data) },
            ],
          };
        }),
      ),
    });
    const abortController = new AbortController();
    signal.addEventListener("abort", () => abortController.abort(), { once: true });
    // An empty folder and no settings, skills or built-in tools: the model gets our prompt and nothing else.
    const cwd = await mkdtemp(join(tmpdir(), "tallyroom-"));
    try {
      const messages = query({
        prompt,
        options: {
          model: this.model,
          effort: "medium",
          systemPrompt: system,
          tools: [],
          skills: [],
          settingSources: [],
          strictMcpConfig: true,
          mcpServers: { [SERVER]: server },
          allowedTools: tools.map(({ name }) => `mcp__${SERVER}__${name}`),
          persistSession: false,
          maxTurns: 25,
          abortController,
          cwd,
          env: cleanEnvironment(),
        },
      });
      for await (const message of messages) {
        if (message.type !== "result") continue;
        if (message.subtype !== "success") throw new DriverError(`The run ended with ${message.subtype}.`);
        // A usage limit or an API failure also arrives as a "success", flagged as an error.
        if (message.is_error) throw new ModelUnavailableError(message.result);
        const { usage } = message;
        return {
          usage: {
            inputTokens: usage.input_tokens,
            outputTokens: usage.output_tokens,
            cacheReadTokens: usage.cache_read_input_tokens,
            cacheWrite5mTokens: usage.cache_creation?.ephemeral_5m_input_tokens ?? 0,
            cacheWrite1hTokens: usage.cache_creation?.ephemeral_1h_input_tokens ?? 0,
          },
        };
      }
      throw new DriverError("The run ended without a result.");
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }
}

/** Drops anything a surrounding Claude Code session would pass on. */
function cleanEnvironment(): Record<string, string | undefined> {
  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith("CLAUDE"));
  return {
    ...Object.fromEntries(inherited),
    CLAUDE_CODE_DISABLE_BUNDLED_SKILLS: "1",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    CLAUDE_CODE_DISABLE_WORKFLOWS: "1",
  };
}
