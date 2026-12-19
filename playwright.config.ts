import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3131";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: "pnpm start -H 127.0.0.1 -p 3131",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    env: { COACH_MODE: "mock" },
  },
});
