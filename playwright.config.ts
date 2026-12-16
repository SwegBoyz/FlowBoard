import { defineConfig } from "@playwright/test";
const origin = process.env.FLOWBOARD_TEST_URL;
if (
  !origin ||
  new URL(origin).hostname !== "127.0.0.1" ||
  !process.env.FLOWBOARD_TEST_RUN
)
  throw Error(
    "Start Playwright with pnpm test:e2e to provision its test database",
  );
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  retries: 0,
  timeout: 120000,
  reporter: "list",
  use: {
    actionTimeout: 15000,
    navigationTimeout: 30000,
    baseURL: origin,
    browserName: "chromium",
    channel: process.env.FLOWBOARD_BROWSER_CHANNEL,
    viewport: { width: 1440, height: 960 },
    launchOptions: { chromiumSandbox: true },
  },
});
