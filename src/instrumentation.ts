// Runs once at server startup: fail fast on missing/invalid env vars.
export async function register() {
  await import("./lib/env");
}
