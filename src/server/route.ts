import "server-only";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { ERROR_STATUS, type Contract, type ErrorCode } from "@/contracts/contract";
import { AppError } from "./errors";
import { log, type Log } from "./log";
import { currentWorkspace } from "./session";
import type { Workspace } from "./workspace";

export interface RouteContext<Params, Input> {
  workspace: Workspace;
  params: Params;
  input: Input;
  log: Log;
  request: Request;
}

/** Next resolves `params` to undefined for a path without any, whatever its types say. */
type NextContext = { params: Promise<Record<string, string | string[] | undefined> | undefined> };

/**
 * Turns a contract and a function into a route handler. Session, validation,
 * the error format and request logging happen here and nowhere else.
 */
export function route<Params extends z.ZodObject, Input extends z.ZodType, Output extends z.ZodType>(
  contract: Contract<Params, Input, Output>,
  handle: (context: RouteContext<z.infer<Params>, z.infer<Input>>) => Promise<z.input<Output> | Response>,
) {
  return async (request: Request, next: NextContext): Promise<Response> => {
    const requestId = request.headers.get("x-request-id") ?? randomUUID();
    const requestLog = log.child({ requestId, route: `${contract.method} ${contract.path}` });
    const began = performance.now();
    let response: Response;
    try {
      const params = parse(contract.params, (await next.params) ?? {});
      const input = parse(contract.input, await readInput(request, contract.method));
      const workspace = await currentWorkspace();
      const result = await handle({ workspace, params, input, log: requestLog, request });
      response = result instanceof Response ? result : Response.json(result);
    } catch (error) {
      if (!(error instanceof AppError)) requestLog.error({ err: error }, "unexpected failure");
      response = errorResponse(error, requestId);
    }
    response.headers.set("x-request-id", requestId);
    response.headers.set("cache-control", "no-store");
    requestLog.info({ status: response.status, ms: Math.round(performance.now() - began) }, "request");
    return response;
  };
}

export function errorResponse(error: unknown, requestId: string): Response {
  const [code, message]: [ErrorCode, string] =
    error instanceof AppError ? [error.code, error.message] : ["internal", "Something went wrong on our side. Nothing was changed."];
  return Response.json({ error: { code, message, requestId } }, { status: ERROR_STATUS[code] });
}

async function readInput(request: Request, method: Contract["method"]): Promise<unknown> {
  if (method === "GET") return Object.fromEntries(new URL(request.url).searchParams);
  const text = await request.text();
  if (text === "") return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("invalid_request", "The body is not valid JSON.");
  }
}

function parse<Schema extends z.ZodType>(schema: Schema, value: unknown): z.infer<Schema> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const [issue] = result.error.issues;
  const where = issue?.path.join(".");
  throw new AppError("invalid_request", `${where ? `${where}: ` : ""}${issue?.message ?? "Invalid request"}`);
}
