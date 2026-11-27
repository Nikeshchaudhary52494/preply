import { createClient } from "@/lib/supabase/server";

// Suggestions for the exam/topic selectors (users may also type their own).
export async function getCatalog() {
  const supabase = await createClient();
  const [exams, topics] = await Promise.all([
    supabase.from("exams").select("name").eq("is_active", true).order("name"),
    supabase.from("topics").select("name").order("name"),
  ]);
  return {
    exams: (exams.data ?? []).map((e) => e.name),
    topics: [...new Set((topics.data ?? []).map((t) => t.name))],
  };
}
