import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  // More parallel dev-server sessions than this time out on sign-in against a remote database.
  workers: isCI ? undefined : 2,
  timeout: 60_000,
  expect: { timeout: 30_000 },
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: isCI ? "npm run start -- -p 3100" : "npm run dev -- -p 3100",
    url: "http://localhost:3100",
    reuseExistingServer: !isCI,
    timeout: 180_000,
    env: {
      DATABASE_URL: process.env.E2E_DATABASE_URL || process.env.DATABASE_URL || "",
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? "",
      AUTH_RATE_LIMIT: "off",
      BETTER_AUTH_URL: "http://localhost:3100",
      EMAIL_DRIVER: "file",
      E2E_MAIL_DIR: ".e2e-mail",
      RECEIPT_STORE: "file",
      RECEIPT_DIR: ".e2e-receipts",
      NEXT_DIST_DIR: ".next-e2e",
    },
  },
});
