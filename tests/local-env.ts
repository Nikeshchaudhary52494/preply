import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// Automated tests always run against the local Supabase stack, using the local values committed
// in .env.example, never the real project configured in .env: they create and delete users.
export const testEnv = parseEnv(readFileSync(".env.example", "utf8")) as Record<
  string,
  string
>;

if (
  !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(
    testEnv.NEXT_PUBLIC_SUPABASE_URL ?? "",
  )
) {
  throw new Error(
    ".env.example must point at local Supabase, e.g. http://127.0.0.1:54321",
  );
}
