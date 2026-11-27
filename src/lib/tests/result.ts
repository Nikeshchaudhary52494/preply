import { createClient } from "@/lib/supabase/server";
import type { OptionLabel, Options } from "@/lib/questions/schema";

export type ReviewItem = {
  id: string;
  position: number;
  questionBankId: string | null;
  text: string;
  options: Options;
  selected: OptionLabel | null;
  correct: OptionLabel;
  explanation: string;
  status: "correct" | "incorrect" | "unanswered";
};

// Full review of a submitted test. RLS guarantees ownership; answer keys are only readable
// once the session is submitted, so this returns null for anything else.
export async function getTestResult(sessionId: string) {
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("test_sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();
  if (!session || session.status !== "submitted")
    return { session, items: null };

  const [questions, keys, attempts] = await Promise.all([
    supabase
      .from("test_session_questions")
      .select("id, position, question_bank_id, question_snapshot")
      .eq("test_session_id", sessionId)
      .order("position"),
    supabase
      .from("test_session_answer_keys")
      .select("test_session_question_id, correct_option, explanation")
      .eq("test_session_id", sessionId),
    supabase
      .from("question_attempts")
      .select("test_session_question_id, selected_option, is_correct")
      .eq("test_session_id", sessionId),
  ]);

  const keyBy = new Map(
    (keys.data ?? []).map((k) => [k.test_session_question_id, k]),
  );
  const attemptBy = new Map(
    (attempts.data ?? []).map((a) => [a.test_session_question_id, a]),
  );

  const items: ReviewItem[] = (questions.data ?? []).map((q) => {
    const snap = q.question_snapshot as {
      question_text: string;
      options: Options;
    };
    const key = keyBy.get(q.id);
    const att = attemptBy.get(q.id);
    const selected = (att?.selected_option ?? null) as OptionLabel | null;
    return {
      id: q.id,
      position: q.position,
      questionBankId: q.question_bank_id,
      text: snap.question_text,
      options: snap.options,
      selected,
      correct: key?.correct_option as OptionLabel,
      explanation: key?.explanation ?? "",
      status:
        selected === null
          ? "unanswered"
          : att?.is_correct
            ? "correct"
            : "incorrect",
    };
  });
  return { session, items };
}
