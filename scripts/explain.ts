/**
 * Fills a database with 2,000 demo workspaces (the default limit) and prints how
 * long the frequent queries take with and without the index meant for them:
 *   npm run explain
 */
import pg from "pg";

const WORKSPACES = 2_000;
const client = new pg.Client(process.env.DATABASE_URL);
await client.connect();

await client.query(`TRUNCATE "Workspace" CASCADE; TRUNCATE "AuditEvent" RESTART IDENTITY`);
await client.query(`
  INSERT INTO "Workspace" ("id", "tokenHash", "mcpTokenHash", "actorId", "expiresAt")
    SELECT gen_random_uuid(), md5('t' || n), md5('m' || n), 'tom', now() + n * interval '40 seconds' FROM generate_series(1, ${WORKSPACES}) n;
  INSERT INTO "Supplier" ("workspaceId", "id", "name", "vatNumber", "country", "currency", "bankAccount", "phone", "email")
    SELECT w."id", 'SUP-' || n, 'Supplier ' || n, 'GB', 'GB', 'GBP', '0', '0', 'x' FROM "Workspace" w, generate_series(1, 12) n;
  INSERT INTO "Bill" ("id", "workspaceId", "supplierId", "invoiceNumber", "normalizedNumber", "invoiceDate", "currency", "grossMinor", "orderLines", "externalId", "postedAt")
    SELECT gen_random_uuid(), "workspaceId", "id", n::text, n::text, now(), 'GBP', 100, '[]', 'x', now() FROM "Supplier", generate_series(1, 3) n;
  INSERT INTO "Invoice" ("id", "workspaceId", "sampleId", "receivedAt", "status", "extraction")
    SELECT gen_random_uuid(), "id", 'sample-' || n, now(), 'IN_REVIEW', jsonb_build_object('page', repeat('x', 1500)) FROM "Workspace", generate_series(1, 13) n;
  INSERT INTO "AuditEvent" ("workspaceId", "invoiceId", "actorKind", "actorId", "action", "summary", "data")
    SELECT "workspaceId", "id", 'agent', 'agent', 'run.finished', 'Proposed to approve this invoice', '{}'
    FROM "Invoice", generate_series(1, 5) n ORDER BY random();
  ANALYZE;
`);

const { rows } = await client.query<{ workspaceId: string; id: string }>(`SELECT "workspaceId", "id" FROM "Invoice" LIMIT 1`);
const { workspaceId, id: invoiceId } = rows[0]!;

const QUERIES = [
  { name: "Audit log, one page", index: "AuditEvent_workspaceId_id_idx", sql: `SELECT * FROM "AuditEvent" WHERE "workspaceId" = '${workspaceId}' ORDER BY "id" DESC LIMIT 41` },
  { name: "History of one invoice", index: "AuditEvent_invoiceId_id_idx", sql: `SELECT * FROM "AuditEvent" WHERE "invoiceId" = '${invoiceId}' ORDER BY "id" DESC LIMIT 50` },
  { name: "Inbox", index: "Invoice_workspaceId_sampleId_key", sql: `SELECT * FROM "Invoice" WHERE "workspaceId" = '${workspaceId}' ORDER BY "receivedAt" DESC` },
  { name: "Earlier bills of a supplier", index: "Bill_workspaceId_supplierId_normalizedNumber_key", sql: `SELECT * FROM "Bill" WHERE "workspaceId" = '${workspaceId}' AND "supplierId" = 'SUP-3'` },
  { name: "Expired workspaces", index: "Workspace_expiresAt_idx", sql: `SELECT "id" FROM "Workspace" WHERE "expiresAt" <= now() ORDER BY "expiresAt" LIMIT 25` },
];

interface Plan {
  "Node Type": string;
  "Index Name"?: string;
  Plans?: Plan[];
}

async function measure(sql: string) {
  const times: number[] = [];
  let plan: Plan | undefined;
  for (let run = 0; run < 15; run++) {
    const result = await client.query<{ "QUERY PLAN": [{ Plan: Plan; "Execution Time": number }] }>(`EXPLAIN (ANALYZE, FORMAT JSON) ${sql}`);
    const [explained] = result.rows[0]!["QUERY PLAN"];
    plan = explained.Plan;
    times.push(explained["Execution Time"]);
  }
  const median = times.toSorted((a, b) => a - b)[7]!;
  return { ms: median.toFixed(3), scan: leaf(plan!) };
}

function leaf(plan: Plan): string {
  return plan.Plans?.[0] ? leaf(plan.Plans[0]) : plan["Node Type"];
}

const count = await client.query<{ table: string; rows: string }>(
  `SELECT relname AS "table", n_live_tup AS "rows" FROM pg_stat_user_tables WHERE relname IN ('Workspace', 'Invoice', 'AuditEvent', 'Bill')`,
);
console.log(count.rows.map(({ table, rows }) => `${table}: ${rows} rows`).join(", "));
const report = [];
for (const { name, index, sql } of QUERIES) {
  const withIndex = await measure(sql);
  // Dropped inside a transaction that is rolled back, so nothing else changes.
  await client.query("BEGIN");
  await client.query(`DROP INDEX "${index}"`);
  const without = await measure(sql);
  await client.query("ROLLBACK");
  report.push({ name, "with (ms)": withIndex.ms, plan: withIndex.scan, "without (ms)": without.ms, "plan without": without.scan });
}
console.table(report);
await client.end();
