import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  ...next,
  ...typescript,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // Business rules stay free of the framework, the database and the model.
    files: ["src/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["react*", "next*", "@prisma/*", "@anthropic-ai/*", "@/server/*", "@/agent/*", "@/features/*"] },
      ],
    },
  },
  {
    // The browser may only talk to the server through the API contracts.
    files: ["src/features/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns: ["@/server/*", "@/generated/*", "@/agent/*"] }] },
  },
  { ignores: [".next/**", "src/generated/**", "next-env.d.ts", "playwright-report/**", ".data/**"] },
];

export default config;
