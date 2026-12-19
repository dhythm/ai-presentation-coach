import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3132";
const password = "loopback-fixture-only";
export default defineConfig({
  testDir: "./loopback",
  use: {
    baseURL,
    httpCredentials: { username: "coach", password },
    permissions: ["microphone"],
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--allow-loopback-in-peer-connection",
      ],
      executablePath: process.env.CHROMIUM_PATH,
    },
  },
  webServer: {
    command: "pnpm start -H 127.0.0.1 -p 3132",
    url: baseURL,
    env: {
      COACH_MODE: "live",
      COACH_PASSWORD: password,
      OPENAI_API_KEY: "unused-loopback-fixture",
    },
  },
});
