import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3132";
export default defineConfig({
  testDir: "./loopback",
  use: {
    baseURL,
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
    command: "pnpm start -p 3132",
    url: baseURL,
    env: {
      OPENAI_API_KEY: "unused-loopback-fixture",
    },
  },
});
