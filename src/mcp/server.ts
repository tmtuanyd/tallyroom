import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ApRecords } from "@/agent/records";
import { LOOKUP_TOOLS } from "@/agent/tools/lookup";
import { ToolError } from "@/agent/tools/tool";

/**
 * Publishes the agent's read-only tools to any MCP client. The list is
 * LOOKUP_TOOLS and nothing else: proposing, approving and posting have no
 * definition here that a client could call.
 */
export function createMcpServer(records: ApRecords): McpServer {
  const server = new McpServer({ name: "tallyroom", version: "1.0.0" });
  for (const tool of LOOKUP_TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      },
      async (input: unknown) => {
        try {
          const { data } = await tool.run(input, records);
          return { content: [{ type: "text", text: JSON.stringify(data) }] };
        } catch (error) {
          if (!(error instanceof ToolError)) throw error;
          return { content: [{ type: "text", text: error.message }], isError: true };
        }
      },
    );
  }
  return server;
}
