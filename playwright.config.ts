import { defineConfig, devices } from "@playwright/test";

const PORT = 4106;

/** Runs against the production build: `npm run build` first. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    // Every test opens a new demo copy, all from one address.
    env: { WORKSPACES_PER_IP_HOUR: "1000", LOG_LEVEL: "warn" },
    reuseExistingServer: false,
  },
});
