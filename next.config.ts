import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  agentRules: false,
  // The agent reads page images from disk while it runs.
  outputFileTracingIncludes: { "/api/invoices/[id]/runs": ["./public/samples/*.page.webp"] },
};

export default config;
