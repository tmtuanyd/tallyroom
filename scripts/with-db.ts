/**
 * Runs a command with a migrated local database:
 *   tsx scripts/with-db.ts [--db=name] <command> [...args]
 * An existing DATABASE_URL wins, so the same commands work against a hosted Postgres.
 */
import { spawn } from "node:child_process";
import { localDatabaseUrl, startLocalDatabase } from "./local-db";

const args = process.argv.slice(2);
const database = args[0]?.startsWith("--db=") ? args.shift()!.slice("--db=".length) : "tallyroom";
const [command, ...rest] = args;
if (!command) throw new Error("Nothing to run");

const isHosted = Boolean(process.env.DATABASE_URL);
const stop = isHosted ? async () => {} : await startLocalDatabase(database);
const env = { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? localDatabaseUrl(database) };

function run(name: string, params: string[]): Promise<number> {
  return new Promise((done) => {
    const child = spawn(name, params, { stdio: "inherit", env });
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => child.kill(signal));
    child.on("exit", (code) => done(code ?? 1));
  });
}

let code = await run("npx", ["prisma", "migrate", "deploy"]);
if (code === 0) code = await run(command, rest);
await stop();
process.exitCode = code;
