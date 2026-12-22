import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";
import { env } from "./env";

export type Db = PrismaClient | Prisma.TransactionClient;

const globals = globalThis as { tallyroomDb?: PrismaClient };

/** One pool per process, kept across hot reloads in development. */
export function db(): PrismaClient {
  globals.tallyroomDb ??= new PrismaClient({
    adapter: new PrismaPg({ connectionString: env().DATABASE_URL, max: 10, connectionTimeoutMillis: 5_000, statement_timeout: 10_000 }),
  });
  return globals.tallyroomDb;
}
