import { z } from "zod";

// Server-side env. Never import this from a Client Component: only NEXT_PUBLIC_* values are
// inlined into browser bundles, so the parse would fail loudly there (and secrets stay out).

// Treat "" (a copied-but-unfilled .env.example line) as unset.
const optional = <T extends z.ZodType>(s: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), s.optional());

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  APP_URL: z.url(),

  OPENAI_API_KEY: optional(z.string()),
  // Optional OpenAI-compatible endpoint (proxy/gateway); also used by the E2E mock provider.
  OPENAI_BASE_URL: optional(z.url()).transform(
    (v) => v ?? "https://api.openai.com/v1",
  ),
  GEMINI_API_KEY: optional(z.string()),
  AI_DEFAULT_PROVIDER: optional(z.enum(["openai", "gemini"])).transform(
    (v) => v ?? "openai",
  ),
  AI_DEFAULT_MODEL: optional(z.string()),
  // Kill switch for provider outages; manual import and practice keep working.
  AI_GENERATION_ENABLED: optional(z.enum(["true", "false"])).transform(
    (v) => v !== "false",
  ),
});

// NEXT_PUBLIC_* must be referenced literally so Next.js can inline them.
const parsed = schema.safeParse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  APP_URL: process.env.APP_URL,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  OPENAI_BASE_URL: process.env.OPENAI_BASE_URL,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  AI_DEFAULT_PROVIDER: process.env.AI_DEFAULT_PROVIDER,
  AI_DEFAULT_MODEL: process.env.AI_DEFAULT_MODEL,
  AI_GENERATION_ENABLED: process.env.AI_GENERATION_ENABLED,
});

if (!parsed.success) {
  throw new Error(
    `Invalid environment variables (see .env.example):\n${z.prettifyError(parsed.error)}`,
  );
}

export const env = parsed.data;
