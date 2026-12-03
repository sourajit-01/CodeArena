import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: "http://localhost:3000",
    launchOptions: { executablePath: process.env.ARENA_BROWSER_EXECUTABLE },
  },
  webServer: process.env.ARENA_E2E_EXTERNAL
    ? undefined
    : {
        command: "npm run start",
        url: "http://localhost:3000",
        reuseExistingServer: !process.env.CI,
      },
});
