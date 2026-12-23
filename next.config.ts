import type { NextConfig } from "next";

const config: NextConfig = {
  // Only the Docker image needs a self-contained server. `next start` does not support one.
  ...(process.env.BUILD_STANDALONE ? { output: "standalone" as const } : {}),
  poweredByHeader: false,
  agentRules: false,
  // The agent reads page images from disk while it runs.
  outputFileTracingIncludes: { "/api/invoices/[id]/runs": ["./public/samples/*.page.webp"] },
};

export default config;
