import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run the real app on its own port, with mocks on for the outside services, the real
// OpenAI agent (OPENAI_API_KEY from .env), and a throwaway database and fake-service state.
const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    ...devices["iPhone 14"],
    browserName: "chromium",
    viewport: { width: 390, height: 844 },
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `sh scripts/dev.sh -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      CAREAGENT_MOCKS: "true",
      ANTHROPIC_API_KEY: "",
      DATABASE_URL: ".e2e/careagent.db",
      FAKES_STATE_DIR: ".e2e/state",
    },
  },
});
