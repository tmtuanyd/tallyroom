import { existsSync } from "node:fs";
import { createConnection } from "node:net";
import { resolve } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const PORT = 54343;
const DATA_DIR = resolve(".data/postgres");

export function localDatabaseUrl(database: string): string {
  return `postgresql://postgres:postgres@127.0.0.1:${PORT}/${database}`;
}

/** Starts the local Postgres unless one is already listening, and returns how to stop it. */
export async function startLocalDatabase(database: string): Promise<() => Promise<void>> {
  const server = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    port: PORT,
    user: "postgres",
    password: "postgres",
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  const alreadyRunning = await isListening(PORT);
  if (!alreadyRunning) {
    if (!existsSync(resolve(DATA_DIR, "PG_VERSION"))) await server.initialise();
    await server.start();
  }
  const client = server.getPgClient();
  await client.connect();
  const found = await client.query("select 1 from pg_database where datname = $1", [database]);
  if (found.rowCount === 0) await client.query(`create database "${database}"`);
  await client.end();
  return async () => {
    if (!alreadyRunning) await server.stop();
  };
}

function isListening(port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = createConnection({ port, host: "127.0.0.1" });
    socket.once("connect", () => (socket.destroy(), done(true)));
    socket.once("error", () => done(false));
  });
}
