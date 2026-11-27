import "server-only";

// Provider-neutral interface. Keys and model names stay on the server; users never pick one.
export type AIImage = { mimeType: string; base64: string };
export type AIRequest = {
  system: string;
  prompt: string;
  images?: AIImage[];
  json?: boolean;
  timeoutMs?: number;
};
export type AIUsage = { inputTokens?: number; outputTokens?: number };
export type AIResponse = { text: string; usage: AIUsage };

export interface AIProvider {
  name: "openai" | "gemini";
  model: string;
  complete(req: AIRequest): Promise<AIResponse>;
}

export class ProviderError extends Error {
  constructor(
    public code:
      "timeout" | "rate_limited" | "provider_error" | "refused" | "bad_request",
    public retryable: boolean,
    public status?: number,
  ) {
    super(code);
  }
}

const DEFAULT_TIMEOUT_MS = 120_000;
export const DEFAULT_MODELS = {
  openai: "gpt-4.1-mini",
  gemini: "gemini-2.5-flash",
} as const;

function fromStatus(status: number): ProviderError {
  if (status === 429) return new ProviderError("rate_limited", true, status);
  if (status === 408 || status >= 500)
    return new ProviderError("provider_error", true, status);
  return new ProviderError("bad_request", false, status);
}

async function post(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs?: number,
) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (e) {
    const name = (e as Error).name;
    if (name === "TimeoutError" || name === "AbortError")
      throw new ProviderError("timeout", true);
    throw new ProviderError("provider_error", true); // network failure
  }
  if (!res.ok) throw fromStatus(res.status);
  return res.json();
}

export function openaiProvider(
  apiKey: string,
  model: string,
  baseUrl = "https://api.openai.com/v1",
): AIProvider {
  return {
    name: "openai",
    model,
    async complete(req) {
      const content = req.images?.length
        ? [
            { type: "text", text: req.prompt },
            ...req.images.map((i) => ({
              type: "image_url",
              image_url: { url: `data:${i.mimeType};base64,${i.base64}` },
            })),
          ]
        : req.prompt;
      const data = await post(
        `${baseUrl.replace(/\/$/, "")}/chat/completions`,
        { Authorization: `Bearer ${apiKey}` },
        {
          model,
          messages: [
            { role: "system", content: req.system },
            { role: "user", content },
          ],
          ...(req.json ? { response_format: { type: "json_object" } } : {}),
        },
        req.timeoutMs,
      );
      const choice = data.choices?.[0];
      if (choice?.message?.refusal) throw new ProviderError("refused", false);
      return {
        text: choice?.message?.content ?? "",
        usage: {
          inputTokens: data.usage?.prompt_tokens,
          outputTokens: data.usage?.completion_tokens,
        },
      };
    },
  };
}

export function geminiProvider(apiKey: string, model: string): AIProvider {
  return {
    name: "gemini",
    model,
    async complete(req) {
      const data = await post(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        { "x-goog-api-key": apiKey },
        {
          systemInstruction: { parts: [{ text: req.system }] },
          contents: [
            {
              role: "user",
              parts: [
                { text: req.prompt },
                ...(req.images ?? []).map((i) => ({
                  inline_data: { mime_type: i.mimeType, data: i.base64 },
                })),
              ],
            },
          ],
          ...(req.json
            ? { generationConfig: { responseMimeType: "application/json" } }
            : {}),
        },
        req.timeoutMs,
      );
      const candidate = data.candidates?.[0];
      if (
        !candidate ||
        candidate.finishReason === "SAFETY" ||
        data.promptFeedback?.blockReason
      ) {
        throw new ProviderError("refused", false);
      }
      return {
        text: (candidate.content?.parts ?? [])
          .map((p: { text?: string }) => p.text ?? "")
          .join(""),
        usage: {
          inputTokens: data.usageMetadata?.promptTokenCount,
          outputTokens: data.usageMetadata?.candidatesTokenCount,
        },
      };
    },
  };
}

// Bounded retry with exponential backoff + jitter, only for transient failures.
export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  baseDelayMs = 1000,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const retryable = e instanceof ProviderError && e.retryable;
      if (!retryable || attempt >= retries) throw e;
      await new Promise((r) =>
        setTimeout(r, baseDelayMs * 2 ** attempt * (0.75 + Math.random() / 2)),
      );
    }
  }
}
