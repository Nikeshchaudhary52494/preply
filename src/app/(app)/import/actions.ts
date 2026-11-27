"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { log } from "@/lib/log";
import { withFingerprints } from "@/lib/questions/fingerprint";
import {
  DIFFICULTIES,
  type FieldError,
  parseQuestionSet,
} from "@/lib/questions/schema";
import { selfGenerationPrompt } from "@/lib/ai/self-generation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const IMPORTS_PER_HOUR = 30;

const inputSchema = z.object({
  idempotencyKey: z.uuid(),
  exam_name: z.string().trim().min(1, "Exam is required").max(100),
  topic: z.string().trim().min(1, "Topic is required").max(100),
  difficulty: z.enum(DIFFICULTIES),
  duration_minutes: z.coerce.number().int().min(1).max(360),
  questions: z.array(z.unknown()).min(1).max(200),
});

export type ImportState = { errors: FieldError[] } | null;

// Creates a practice test from user-supplied questions. No AI, no credits. The payload is
// re-validated here with the same parser used for AI output; the browser check is a preview.
export async function createImportedTest(
  input: z.input<typeof inputSchema>,
): Promise<ImportState> {
  const user = await requireUser();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      errors: parsed.error.issues.map((i) => ({
        index: null,
        field: i.path.join("."),
        message: i.message,
      })),
    };
  }
  const p = parsed.data;

  const result = parseQuestionSet({ questions: p.questions }, "user_imported");
  if (result.errors.length) return { errors: result.errors };

  const admin = createAdminClient();
  const { count } = await admin
    .from("test_sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("test_type", "imported")
    .gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= IMPORTS_PER_HOUR) {
    return {
      errors: [
        {
          index: null,
          field: "rate_limit",
          message: "Too many imports this hour. Please try again later.",
        },
      ],
    };
  }

  const { data: sessionId, error } = await admin.rpc("create_test_session", {
    p_user_id: user.id,
    p_idempotency_key: p.idempotencyKey,
    p_test_type: "imported",
    p_exam_name: p.exam_name,
    p_topic: p.topic,
    p_difficulty: p.difficulty,
    p_duration_seconds: p.duration_minutes * 60,
    p_questions: withFingerprints(result.questions),
  });
  if (error || !sessionId) {
    log.error("import.create_failed", {
      userId: user.id,
      code: error?.code,
      message: error?.message,
    });
    return {
      errors: [
        {
          index: null,
          field: "server",
          message: "Couldn't create the test. Please try again.",
        },
      ],
    };
  }
  log.info("import.created", {
    userId: user.id,
    sessionId,
    count: result.questions.length,
  });
  redirect(`/tests/${sessionId}`);
}

const extractSchema = z.object({
  fileId: z.uuid(),
  count: z.coerce.number().int().min(1).max(200),
  exam_name: z.string().trim().max(100).default(""),
  topic: z.string().trim().max(100).default(""),
  difficulty: z.enum(DIFFICULTIES).default("Hard"),
});

// Self-service extraction: the canonical prompt in "extract" mode with the file's text,
// to run in an external AI tool. No provider call here, so no credits.
export async function extractionPrompt(
  input: z.input<typeof extractSchema>,
): Promise<{ prompt?: string; error?: string }> {
  const user = await requireUser();
  const p = extractSchema.safeParse(input);
  if (!p.success)
    return { error: "Choose a processed file and how many questions it has." };
  const supabase = await createClient();
  const { data: file } = await supabase
    .from("reference_files")
    .select("processing_status")
    .eq("id", p.data.fileId)
    .maybeSingle();
  if (file?.processing_status !== "ready")
    return { error: "That file isn't ready yet." };
  const prompt = await selfGenerationPrompt(user.id, {
    exam_name: p.data.exam_name || "As stated in the source",
    topic: p.data.topic || "As stated in the source",
    count: p.data.count,
    difficulty: p.data.difficulty,
    duration_minutes: p.data.count,
    reference_file_id: p.data.fileId,
    reference_mode: "extract",
  });
  return { prompt };
}

const promptSchema = z.object({
  exam_name: z.string().trim().min(1, "Enter an exam").max(100),
  topic: z.string().trim().min(1, "Enter a subject or topic").max(100),
  count: z.coerce
    .number()
    .int()
    .min(1, "At least 1 question")
    .max(100, "At most 100 questions"),
  difficulty: z.enum(DIFFICULTIES),
  instructions: z.string().trim().max(1000).optional(),
});

export type PromptState =
  null | { prompt: string } | { errors: Record<string, string> };

// "Generate with ChatGPT/Gemini": the app's own question prompt, filled in, for the user to run
// in an external AI tool. No provider call and no credits.
export async function importPrompt(
  _prev: PromptState,
  formData: FormData,
): Promise<PromptState> {
  const user = await requireUser();
  const p = promptSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) {
    return {
      errors: Object.fromEntries(
        p.error.issues.map((i) => [String(i.path[0]), i.message]),
      ),
    };
  }
  const prompt = await selfGenerationPrompt(user.id, {
    ...p.data,
    duration_minutes: p.data.count,
  });
  return { prompt };
}
