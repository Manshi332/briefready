import { defineConfig, devices } from "@playwright/test";
const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: { baseURL: "http://localhost:3100", launchOptions, permissions: ["clipboard-read", "clipboard-write"] },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: "node tests/e2e/mock-ai.mjs", port: 3101, reuseExistingServer: false },
    { command: "npm run build && npx next start -p 3100", port: 3100, timeout: 180_000, reuseExistingServer: false,
      env: { GROQ_API_KEY: "stand-in", GROQ_BASE_URL: "http://localhost:3101", RATE_LIMIT: "1000" } },
  ],
});
