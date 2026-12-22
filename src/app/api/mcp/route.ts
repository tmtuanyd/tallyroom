import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcpServer } from "@/mcp/server";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { takeAllowance, WINDOW } from "@/server/limits";
import { log } from "@/server/log";
import { WorkspaceRecords } from "@/server/records";
import { errorResponse } from "@/server/route";
import { findWorkspaceForMcp, type Workspace } from "@/server/workspace";

const REQUESTS_PER_HOUR = 600;

/** Stateless Streamable HTTP. The bearer token decides whose records are read, and can only read. */
export async function POST(request: Request): Promise<Response> {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  try {
    const workspace = await authenticate(request);
    const server = createMcpServer(new WorkspaceRecords(db(), workspace.id));
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (error) {
    if (!(error instanceof AppError)) log.error({ err: error, requestId }, "MCP request failed");
    return errorResponse(error, requestId);
  }
}

/** This server keeps no sessions, so there is no stream to open and nothing to delete. */
export function GET(): Response {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}
export const DELETE = GET;

async function authenticate(request: Request): Promise<Workspace> {
  const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const workspace = token ? await findWorkspaceForMcp(token) : null;
  if (!workspace) throw new AppError("workspace_expired", "The token is missing, wrong or expired. Copy a new one from the Connections page.");
  if (!(await takeAllowance(`mcp:${workspace.id}`, REQUESTS_PER_HOUR, WINDOW.hour))) {
    throw new AppError("rate_limited", "Too many requests. Try again within the hour.");
  }
  return workspace;
}
