import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3181";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    command: "npm run dev -- --port 3181",
    url: baseURL + "/ucs",
    reuseExistingServer: false,
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      // Tests deliver to a local fake SMTP server, never to a real mailbox.
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: "3182",
      SMTP_USER: "sender@example.com",
      SMTP_PASS: "test",
      SUPPORT_MAIL_FROM: "sender@example.com",
      SUPPORT_MAIL_TO: "team@example.com",
    },
  },
});
