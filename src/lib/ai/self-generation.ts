import "server-only";
import type { JobInput } from "@/lib/ai/jobs";
import { buildQuestionPrompt, REFERENCE_TEXT_LIMIT } from "@/lib/ai/prompt";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// "Generate it yourself": the exact template internal generation uses, filled with the
// user's choices and their own reference/previous-question context. No provider call.
export async function selfGenerationPrompt(
  userId: string,
  input: JobInput,
): Promise<string> {
  const supabase = await createClient();
  const admin = createAdminClient();
  const [file, mine] = await Promise.all([
    input.reference_file_id
      ? supabase
          .from("reference_files")
          .select("extracted_text")
          .eq("id", input.reference_file_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    admin
      .from("question_bank")
      .select("question_text")
      .eq("created_by", userId)
      .ilike(
        "exam_name",
        input.exam_name.replace(/[\\%_]/g, (c) => `\\${c}`),
      )
      .ilike(
        "topic",
        input.topic.replace(/[\\%_]/g, (c) => `\\${c}`),
      )
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  return buildQuestionPrompt({
    examName: input.exam_name,
    topic: input.topic,
    count: input.count,
    difficulty: input.difficulty,
    userInstructions: input.instructions,
    referenceText: file.data?.extracted_text?.slice(0, REFERENCE_TEXT_LIMIT),
    referenceMode: input.reference_mode,
    excludedQuestions: (mine.data ?? []).map((q) => q.question_text),
  });
}

export function importHref(
  input: Pick<JobInput, "exam_name" | "topic" | "difficulty">,
) {
  return `/import?${new URLSearchParams({ exam: input.exam_name, topic: input.topic, difficulty: input.difficulty })}`;
}
