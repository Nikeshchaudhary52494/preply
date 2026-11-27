import { defineConfig } from "vitest/config";

// Runs against the local Supabase stack (npx supabase start).
export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
