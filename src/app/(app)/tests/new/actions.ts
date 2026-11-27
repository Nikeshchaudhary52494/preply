"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getProvider } from "@/lib/ai/config";
import { type JobInput, runGenerationJob } from "@/lib/ai/jobs";
import { importHref, selfGenerationPrompt } from "@/lib/ai/self-generation";
import { requireUser } from "@/lib/auth";
import { QUESTION_COUNT } from "@/lib/config";
import { log } from "@/lib/log";
import { DIFFICULTIES } from "@/lib/questions/schema";
import { rpcCode } from "@/lib/rpc-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type GenerateState =
  | null
  | { status: "invalid"; errors: Record<string, string> }
  | {
      status: "insufficient_credits" | "ai_unavailable" | "prompt";
      prompt: string;
      importHref: string;
    }
  | { status: "rate_limited" | "error"; message: string };

const schema = z.object({
  idempotency_key: z.uuid(),
  exam_name: z.string().trim().min(1, "Enter an exam").max(100),
  topic: z.string().trim().min(1, "Enter a subject or topic").max(100),
  count: z.coerce
    .number()
    .int()
    .min(QUESTION_COUNT.min, `At least ${QUESTION_COUNT.min} questions`)
    .max(QUESTION_COUNT.max, `At most ${QUESTION_COUNT.max} questions`),
  difficulty: z.enum(DIFFICULTIES),
  duration_minutes: z.coerce
    .number()
    .int()
    .min(1, "At least 1 minute")
    .max(360, "At most 360 minutes"),
  instructions: z
    .string()
    .trim()
    .max(1000, "Keep instructions under 1000 characters")
    .optional(),
  reference_file_id: z
    .union([z.uuid(), z.literal("")])
    .optional()
    .transform((v) => v || undefined),
  reference_mode: z
    .enum(["concepts", "extract", "context"])
    .default("concepts"),
  intent: z.enum(["generate", "prompt"]).default("generate"),
});

export async function generateTest(
  _prev: GenerateState,
  formData: FormData,
): Promise<GenerateState> {
  const user = await requireUser();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      status: "invalid",
      errors: Object.fromEntries(
        parsed.error.issues.map((i) => [String(i.path[0]), i.message]),
      ),
    };
  }
  const { idempotency_key, intent, ...rest } = parsed.data;
  const input: JobInput = rest;

  if (input.reference_file_id) {
    const supabase = await createClient();
    const { data: file } = await supabase
      .from("reference_files")
      .select("processing_status")
      .eq("id", input.reference_file_id)
      .maybeSingle();
    if (file?.processing_status !== "ready") {
      return {
        status: "invalid",
        errors: {
          reference_file_id: "That reference file isn't ready to use.",
        },
      };
    }
  }

  const selfGenerate = async (
    status: "insufficient_credits" | "ai_unavailable" | "prompt",
  ) => ({
    status,
    prompt: await selfGenerationPrompt(user.id, input),
    importHref: importHref(input),
  });

  if (intent === "prompt") return selfGenerate("prompt");
  const provider = getProvider();
  if (!provider) return selfGenerate("ai_unavailable");

  // Reserve credits and create the job atomically; the idempotency key makes double
  // submits and retries return the same job without a second charge.
  const admin = createAdminClient();
  const { data, error } = await admin
    .rpc("start_generation_job", {
      p_user_id: user.id,
      p_idempotency_key: idempotency_key,
      p_input: input,
      p_requested_count: input.count,
      p_provider: provider.name,
      p_model: provider.model,
    })
    .single();

  if (error || !data) {
    const code = rpcCode(error);
    if (code === "insufficient_credits")
      return selfGenerate("insufficient_credits");
    if (code === "rate_limited") {
      return {
        status: "rate_limited",
        message:
          "You've started a lot of generations this hour. Please wait a bit and try again.",
      };
    }
    log.error("generation.start_failed", {
      userId: user.id,
      code: error?.code,
      message: error?.message,
    });
    return {
      status: "error",
      message: "Couldn't start generation. Please try again.",
    };
  }

  if (data.created) {
    log.info("generation.queued", {
      jobId: data.job_id,
      userId: user.id,
      count: input.count,
    });
    after(() => runGenerationJob(data.job_id));
  }
  redirect(`/tests/generating/${data.job_id}`);
}
