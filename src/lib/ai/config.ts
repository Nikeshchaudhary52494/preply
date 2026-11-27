import "server-only";
import {
  DEFAULT_MODELS,
  geminiProvider,
  openaiProvider,
  type AIProvider,
} from "@/lib/ai/providers";
import { env } from "@/lib/env";

// The configured provider, or null when AI is switched off (AI_GENERATION_ENABLED=false)
// or has no key. Callers fall back to the self-generation prompt.
export function getProvider(): AIProvider | null {
  if (!env.AI_GENERATION_ENABLED) return null;
  const name = env.AI_DEFAULT_PROVIDER;
  const model = env.AI_DEFAULT_MODEL ?? DEFAULT_MODELS[name];
  if (name === "openai" && env.OPENAI_API_KEY)
    return openaiProvider(env.OPENAI_API_KEY, model, env.OPENAI_BASE_URL);
  if (name === "gemini" && env.GEMINI_API_KEY)
    return geminiProvider(env.GEMINI_API_KEY, model);
  return null;
}
