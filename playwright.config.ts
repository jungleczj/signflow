import { defineConfig } from "playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  reporter: "list",
  use: process.env.PLAYWRIGHT_EXECUTABLE_PATH
    ? {
        launchOptions: {
          executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
        },
      }
    : undefined,
});
