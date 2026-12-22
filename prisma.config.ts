import { defineConfig } from "prisma/config";

// `prisma generate` runs at install time, before a database exists, so a
// missing URL is only an error for the commands that connect.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
