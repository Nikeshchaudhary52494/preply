import "server-only";
import {
  buildQuestionPrompt,
  type PromptInput,
  SYSTEM_WRAPPER,
} from "@/lib/ai/prompt";
import {
  type AIProvider,
  type AIUsage,
  ProviderError,
  withRetry,
} from "@/lib/ai/providers";
import {
  parseQuestionSet,
  type Question,
  questionKey,
} from "@/lib/questions/schema";

export const BATCH_SIZE = 15;
const MAX_PARALLEL = 4;
export const MAX_ROUNDS = 3;
const CALL_TIMEOUT_MS = 90_000;
const MIN_CALL_MS = 20_000;

export type GenerationResult = {
  questions: Question[];
  rejected: number;
  usage: AIUsage;
  /** Why we came up short, when we did. */
  failure:
    | "provider_timeout"
    | "provider_error"
    | "invalid_output"
    | "duplicates"
    | null;
};

// Generates exactly `count` validated, de-duplicated questions or reports a clear shortfall.
// Round 1 runs batches in parallel (each told to cover a different slice of the syllabus);
// later rounds top up only the missing count, excluding what was already accepted. Every
// response goes through the same parser used for user imports. Bounded: MAX_ROUNDS rounds,
// each provider call with bounded retry.
export async function generateQuestions(
  input: PromptInput,
  deps: {
    provider: AIProvider;
    existingKeys: Set<string>;
    retryDelayMs?: number;
    /** Epoch ms; no new round starts if it can't finish before this (serverless time limits). */
    deadline?: number;
  },
): Promise<GenerationResult> {
  const accepted: Question[] = [];
  const seen = new Set(deps.existingKeys);
  const usage: AIUsage = { inputTokens: 0, outputTokens: 0 };
  let rejected = 0;
  let lastProviderError: ProviderError | null = null;
  let sawDuplicates = false;
  let sawInvalid = false;

  const timeLeft = () =>
    deps.deadline ? deps.deadline - Date.now() : Infinity;
  for (
    let round = 0;
    round < MAX_ROUNDS &&
    accepted.length < input.count &&
    timeLeft() > MIN_CALL_MS;
    round++
  ) {
    const need = input.count - accepted.length;
    const sizes: number[] = [];
    for (
      let left = need;
      left > 0 && sizes.length < MAX_PARALLEL;
      left -= BATCH_SIZE
    ) {
      sizes.push(Math.min(BATCH_SIZE, left));
    }

    const excluded = [
      ...(input.excludedQuestions ?? []),
      ...accepted.map((q) => q.question_text),
    ];
    const responses = await Promise.allSettled(
      sizes.map((size, i) => {
        const prompt = buildQuestionPrompt({
          ...input,
          count: size,
          excludedQuestions: excluded.slice(-60),
          batchNote:
            sizes.length > 1
              ? `This is batch ${i + 1} of ${sizes.length} generated in parallel. Divide the syllabus for this topic into ${sizes.length} roughly equal parts and write questions only from part ${i + 1}.`
              : undefined,
        });
        return withRetry(
          () =>
            deps.provider.complete({
              system: SYSTEM_WRAPPER,
              prompt,
              json: true,
              timeoutMs: Math.min(CALL_TIMEOUT_MS, timeLeft()),
            }),
          timeLeft() === Infinity ? 2 : 1,
          deps.retryDelayMs ?? 1000,
        );
      }),
    );

    for (const r of responses) {
      if (r.status === "rejected") {
        if (r.reason instanceof ProviderError) lastProviderError = r.reason;
        else throw r.reason;
        continue;
      }
      usage.inputTokens! += r.value.usage.inputTokens ?? 0;
      usage.outputTokens! += r.value.usage.outputTokens ?? 0;
      const parsed = parseQuestionSet(
        r.value.text,
        input.referenceMode === "extract" ? "reference_based" : "from_model",
      );
      rejected += parsed.errors.length;
      if (parsed.errors.length) sawInvalid = true;
      for (const q of parsed.questions) {
        const key = questionKey(q);
        if (seen.has(key) || accepted.length >= input.count) {
          if (seen.has(key)) {
            rejected++;
            sawDuplicates = true;
          }
          continue;
        }
        seen.add(key);
        accepted.push(q);
      }
    }
  }

  let failure: GenerationResult["failure"] = null;
  if (accepted.length < input.count) {
    if (lastProviderError && !accepted.length) {
      failure =
        lastProviderError.code === "timeout"
          ? "provider_timeout"
          : "provider_error";
    } else if (sawDuplicates && !sawInvalid) failure = "duplicates";
    else if (lastProviderError)
      failure =
        lastProviderError.code === "timeout"
          ? "provider_timeout"
          : "provider_error";
    else failure = "invalid_output";
  }
  return { questions: accepted, rejected, usage, failure };
}
