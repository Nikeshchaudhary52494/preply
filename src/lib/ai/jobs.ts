import "server-only";
import { getProvider } from "@/lib/ai/config";
import { generateQuestions } from "@/lib/ai/generate";
import { REFERENCE_TEXT_LIMIT, type ReferenceMode } from "@/lib/ai/prompt";
import { log } from "@/lib/log";
import { withFingerprints } from "@/lib/questions/fingerprint";
import {
  type Difficulty,
  type Options,
  questionKey,
} from "@/lib/questions/schema";
import { createAdminClient } from "@/lib/supabase/admin";

export type JobInput = {
  exam_name: string;
  topic: string;
  count: number;
  difficulty: Difficulty;
  duration_minutes: number;
  instructions?: string;
  reference_file_id?: string;
  reference_mode?: ReferenceMode;
};

const EXISTING_SCAN_LIMIT = 5000;
// Generation must finish inside the platform's function limit (maxDuration = 300s on the
// create-test route), leaving time to save the test and settle credits.
const GENERATION_BUDGET_MS = 240_000;
// Case-insensitive exact match: escape LIKE wildcards in user-typed names.
const exact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// Background work for one generation job (runs via after() so the request returns quickly).
// Never throws: every path ends in finish_generation_job, which refunds unused credits.
export async function runGenerationJob(jobId: string) {
  const admin = createAdminClient();
  const started = Date.now();

  const { data: job } = await admin
    .from("generation_jobs")
    .update({ status: "processing", started_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("status", "queued")
    .select("*")
    .maybeSingle();
  if (!job) return; // already picked up or finished

  const fail = async (code: string, extra: Record<string, unknown> = {}) => {
    await admin.rpc("finish_generation_job", {
      p_job_id: jobId,
      p_status: "failed",
      p_error_code: code,
      ...extra,
    });
    log.warn("generation.failed", {
      jobId,
      userId: job.user_id,
      code,
      ms: Date.now() - started,
    });
  };

  try {
    const input = job.input as JobInput;
    const provider = getProvider();
    if (!provider) return await fail("ai_disabled");

    let referenceText: string | undefined;
    let referenceName: string | undefined;
    if (input.reference_file_id) {
      const { data: file } = await admin
        .from("reference_files")
        .select("extracted_text, processing_status, original_filename")
        .eq("id", input.reference_file_id)
        .eq("user_id", job.user_id)
        .maybeSingle();
      if (!file || file.processing_status !== "ready" || !file.extracted_text)
        return await fail("reference_unavailable");
      referenceText = file.extracted_text.slice(0, REFERENCE_TEXT_LIMIT);
      referenceName = file.original_filename;
    }

    // Duplicate scope: same exam + topic across the bank (compared in-app only, never sent
    // to the provider). The prompt only gets this user's own recent questions.
    const [{ data: existing }, { data: mine }] = await Promise.all([
      admin
        .from("question_bank")
        .select("question_text, options")
        .ilike("exam_name", exact(input.exam_name))
        .ilike("topic", exact(input.topic))
        .order("created_at", { ascending: false })
        .limit(EXISTING_SCAN_LIMIT),
      admin
        .from("question_bank")
        .select("question_text")
        .eq("created_by", job.user_id)
        .ilike("exam_name", exact(input.exam_name))
        .ilike("topic", exact(input.topic))
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    const result = await generateQuestions(
      {
        examName: input.exam_name,
        topic: input.topic,
        count: input.count,
        difficulty: input.difficulty,
        userInstructions: input.instructions,
        referenceText,
        referenceMode: input.reference_mode,
        excludedQuestions: (mine ?? []).map((q) => q.question_text),
      },
      {
        provider,
        deadline: started + GENERATION_BUDGET_MS,
        existingKeys: new Set(
          (existing ?? []).map((q) =>
            questionKey({
              question_text: q.question_text,
              options: q.options as Options,
            }),
          ),
        ),
      },
    );

    const usage = {
      ...result.usage,
      provider: provider.name,
      model: provider.model,
      ms: Date.now() - started,
    };
    if (!result.questions.length) {
      return await fail(result.failure ?? "invalid_output", {
        p_rejected: result.rejected,
        p_usage: usage,
      });
    }

    const { data: sessionId, error } = await admin.rpc("create_test_session", {
      p_user_id: job.user_id,
      p_idempotency_key: `job:${jobId}`,
      p_test_type: "generated",
      p_exam_name: input.exam_name,
      p_topic: input.topic,
      p_difficulty: input.difficulty,
      p_duration_seconds: input.duration_minutes * 60,
      p_questions: withFingerprints(
        result.questions.map((q) =>
          referenceName
            ? { ...q, source_ref: q.source_ref ?? referenceName }
            : q,
        ),
      ),
      p_source_file_id: input.reference_file_id,
    });
    if (error || !sessionId) {
      log.error("generation.save_failed", {
        jobId,
        code: error?.code,
        message: error?.message,
      });
      return await fail("save_failed", {
        p_rejected: result.rejected,
        p_usage: usage,
      });
    }

    const perQuestion = job.requested_count
      ? job.credits_reserved / job.requested_count
      : 0;
    await admin.rpc("finish_generation_job", {
      p_job_id: jobId,
      p_status: "completed",
      p_accepted: result.questions.length,
      p_rejected: result.rejected,
      p_used_credits: Math.round(result.questions.length * perQuestion),
      p_error_code: result.failure ?? undefined,
      p_test_session_id: sessionId,
      p_usage: usage,
    });
    log.info("generation.completed", {
      jobId,
      userId: job.user_id,
      requested: job.requested_count,
      accepted: result.questions.length,
      rejected: result.rejected,
      ...usage,
    });
  } catch (e) {
    log.error("generation.crashed", { jobId, error: (e as Error).message });
    await fail("internal_error");
  }
}
