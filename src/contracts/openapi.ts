import { z } from "zod";
import { ERROR_STATUS, errorBodySchema, type Contract } from "./contract";
import * as invoice from "./invoice";
import * as workspace from "./workspace";

export const CONTRACTS: Contract[] = [
  invoice.getInvoice,
  invoice.startRun,
  invoice.correctField,
  invoice.clearFinding,
  invoice.postInvoice,
  invoice.rejectInvoice,
  invoice.messageSupplier,
  workspace.updateSession,
  workspace.resetWorkspace,
  workspace.listAudit,
  workspace.exportLedger,
];

/** Content types that are not plain JSON. */
const MEDIA_TYPES = new Map<Contract, string>([
  [invoice.startRun, "application/x-ndjson"],
  [workspace.exportLedger, "text/csv"],
]);

export function openApiDocument() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const contract of CONTRACTS) {
    const path = (paths[contract.path] ??= {});
    path[contract.method.toLowerCase()] = {
      summary: contract.summary,
      parameters: [
        ...parameters(contract.params, "path"),
        ...(contract.method === "GET" && contract.input instanceof z.ZodObject ? parameters(contract.input, "query") : []),
      ],
      ...(contract.method === "GET"
        ? {}
        : { requestBody: { content: { "application/json": { schema: jsonSchema(contract.input) } } } }),
      responses: {
        200: { description: "Done", content: { [MEDIA_TYPES.get(contract) ?? "application/json"]: { schema: jsonSchema(contract.output) } } },
        ...errorResponses(contract),
      },
    };
  }
  return {
    openapi: "3.1.0",
    info: { title: "Tallyroom", version: "1.0.0", description: "Every request needs the session cookie that the pages set." },
    paths,
  };
}

function errorResponses({ errors }: Contract) {
  // Any endpoint can find the workspace expired, or fail unexpectedly.
  const codes = new Set([...errors, "workspace_expired", "internal"] as const);
  return Object.fromEntries(
    [...codes].map((code) => [
      ERROR_STATUS[code],
      { description: code, content: { "application/json": { schema: jsonSchema(errorBodySchema) } } },
    ]),
  );
}

function parameters(schema: z.ZodObject, location: "path" | "query") {
  return Object.entries(schema.shape).map(([name, value]) => ({
    name,
    in: location,
    required: location === "path",
    schema: jsonSchema(value as z.ZodType),
  }));
}

function jsonSchema(schema: z.ZodType) {
  const { $schema: _, ...rest } = z.toJSONSchema(schema);
  return rest;
}
