import { defineConfig, devices } from "@playwright/test";
import { testEnv } from "./tests/local-env";

// Port 3100 so a dev server on 3000 doesn't collide. Builds and runs the app against the
// local Supabase values in .env.example (overriding .env), never the real project.
const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "node e2e/mock-openai.mjs",
      port: 3199,
      reuseExistingServer: true,
    },
    {
      command: `npm run build && npx next start -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: true,
      timeout: 240_000,
      // AI calls go to the local mock provider, never a real one.
      env: {
        ...testEnv,
        APP_URL: `http://localhost:${PORT}`,
        AI_DEFAULT_PROVIDER: "openai",
        OPENAI_API_KEY: "e2e-mock-key",
        OPENAI_BASE_URL: "http://localhost:3199/v1",
        AI_GENERATION_ENABLED: "true",
      },
    },
  ],
});
