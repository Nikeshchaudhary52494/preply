// Creates a mock test in a user's account from a checked question-paper file. The workflow
// for preparing the file is in AGENTS.md ("Importing a question paper as a mock test").
//
//   npm run import:paper -- paper.json --check
//   npm run import:paper -- paper.json
//
// --check validates only (it reads the account to catch repeats). Without it, the test is created in
// the database that .env points at (the hosted project). Re-running a file returns the same test.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  parseQuestionSet,
  questionKey,
  repeatFinder,
} from "../src/lib/questions/schema.ts";

const [file, flag] = process.argv.slice(2);
if (!file)
  throw new Error("Usage: scripts/import-paper.mjs <paper.json> [--check]");
const raw = readFileSync(file, "utf8");
const paper = JSON.parse(raw);

// The question bank only accepts these; "Mixed" is for tests, not questions.
const BANK_DIFFICULTIES = ["Moderate", "Hard", "Very Hard", "Extremely Hard"];
if (!BANK_DIFFICULTIES.includes(paper.difficulty))
  throw new Error(`difficulty must be one of: ${BANK_DIFFICULTIES.join(", ")}`);
for (const k of [
  "email",
  "exam_name",
  "topic",
  "paper_questions",
  "paper_minutes",
])
  if (!paper[k]) throw new Error(`missing "${k}"`);

// The parser drops fields it doesn't know, such as the paper's question number "n".
const parsed = parseQuestionSet(
  paper.questions.map((q) => ({
    ...q,
    source_ref: q.source_ref ?? paper.source_ref,
  })),
  "user_imported",
);
if (parsed.errors.length) {
  console.error(parsed.errors);
  process.exit(1);
}

// Keep the paper's time per question (e.g. 100 questions in 60 min -> 36 s each).
const seconds = Math.round(
  (parsed.questions.length * paper.paper_minutes * 60) / paper.paper_questions,
);
const keys = {};
for (const q of parsed.questions)
  keys[q.correct_option] = (keys[q.correct_option] ?? 0) + 1;
console.log({
  questions: parsed.questions.length,
  duration: `${Math.floor(seconds / 60)} min ${seconds % 60} s`,
  answers: keys,
});

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false } },
);
const { data: user, error: userError } = await db
  .from("profiles")
  .select("id")
  .eq("email", paper.email)
  .maybeSingle();
if (userError || !user) throw new Error(`no account for ${paper.email}`);

const idempotencyKey = `paper:${createHash("sha256").update(raw).digest("hex").slice(0, 32)}`;
const { data: existing } = await db
  .from("test_sessions")
  .select("id")
  .eq("user_id", user.id)
  .eq("idempotency_key", idempotencyKey)
  .maybeSingle();
if (existing) {
  console.log(`Already imported as test ${existing.id}`);
  process.exit(0);
}

// No repeats of any question already in this account (earlier mocks and papers).
const earlier = repeatFinder();
for (let from = 0; ; from += 1000) {
  const { data: page, error: bankError } = await db
    .from("question_bank")
    .select("topic, question_text, options")
    .eq("created_by", user.id)
    .range(from, from + 999);
  if (bankError) throw bankError;
  for (const b of page) earlier.add(b, `[${b.topic}] ${b.question_text}`);
  if (page.length < 1000) break;
}
const repeats = parsed.questions
  .map((q, i) => ({ question: i + 1, repeats: earlier.find(q) }))
  .filter((r) => r.repeats);
if (repeats.length) {
  console.error("Repeats of questions already in this account:", repeats);
  process.exit(1);
}
if (flag === "--check") process.exit(0);

const { data: sessionId, error } = await db.rpc("create_test_session", {
  p_user_id: user.id,
  p_idempotency_key: idempotencyKey,
  p_test_type: "imported",
  p_exam_name: paper.exam_name,
  p_topic: paper.topic,
  p_difficulty: paper.difficulty,
  p_duration_seconds: seconds,
  // Same fingerprint as src/lib/questions/fingerprint.ts (server-only, so not importable here).
  p_questions: parsed.questions.map((q) => ({
    ...q,
    normalized_fingerprint: createHash("sha256")
      .update(questionKey(q))
      .digest("hex"),
  })),
});
if (error) throw error;
console.log(
  `Created test ${sessionId} for ${paper.email} on ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host}`,
);
