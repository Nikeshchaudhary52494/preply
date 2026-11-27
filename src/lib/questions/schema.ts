// Canonical MCQ format and quality rules. Pure module: runs in the browser (import preview)
// and on the server (import, AI output), so both paths apply exactly the same checks.
import { z } from "zod";

export const OPTION_LABELS = ["A", "B", "C", "D"] as const;
export type OptionLabel = (typeof OPTION_LABELS)[number];
export type Options = Record<OptionLabel, string>;

export const DIFFICULTIES = [
  "Moderate",
  "Hard",
  "Very Hard",
  "Extremely Hard",
] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const QUESTION_TYPES = [
  "error_spotting",
  "vocabulary",
  "spelling",
  "fill_blank",
  "idiom",
  "one_word_substitution",
  "sentence_improvement",
  "sentence_ordering",
  "voice",
  "narration",
  "grammar",
  "comprehension",
  "factual",
  "conceptual",
  "other",
] as const;

export const SOURCE_TYPES = [
  "generated",
  "reference_based",
  "user_imported",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const LIMITS = {
  questionText: 6000,
  option: 1000,
  explanation: 4000,
  questionsPerSet: 200,
} as const;

export type Question = {
  question_text: string;
  question_type: (typeof QUESTION_TYPES)[number];
  options: Options;
  correct_option: OptionLabel;
  explanation: string;
  topic_tag: string | null;
  source_type: SourceType;
  source_ref: string | null;
};

export type FieldError = {
  index: number | null;
  field: string;
  message: string;
};

export type ParseResult = {
  meta: { exam_name?: string; topic?: string; difficulty?: Difficulty };
  questions: Question[];
  errors: FieldError[];
  total: number;
};

// --- Normalization -----------------------------------------------------------------------

// Options: case, width (NFKC), whitespace and a trailing full stop don't make options
// different. Symbols and signs do ("-5" vs "5"), so they're kept.
export function normalizeOption(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.。]$/, "");
}

// Question text: additionally ignore quotes and sentence punctuation.
export function normalizeQuestionText(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[.,;:!?'"“”‘’`()[\]{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Identity used for duplicate detection: question text + the option set (order-insensitive),
// so "choose the correct spelling" stems with different options aren't false duplicates.
export function questionKey(
  q: Pick<Question, "question_text" | "options">,
): string {
  const opts = OPTION_LABELS.map((l) => normalizeOption(q.options[l])).sort();
  return `${normalizeQuestionText(q.question_text)}\u0000${opts.join("\u0001")}`;
}

// Repeat detection for a test and against the bank: a question is a repeat of an earlier one if
// they share at least 3 of their 4 options, at least 80% of their words and at least 70% of their
// consecutive word pairs. That catches the same question lightly reworded or with one option
// swapped ("next term in the letter series: B, E, J, Q, Z" vs "next term in the series: B, E, J,
// Q, Z"), while generic stems with different options ("Choose the correctly spelt word") and
// different questions that share a long instruction and generic options (syllogisms, seating
// puzzles, data sufficiency) stay distinct: the word-pair check is order-aware, so the shared
// instruction can't outweigh different content.
// ponytail: word-overlap heuristic; a fully paraphrased repeat slips through. Embeddings if needed.
const overlap = (a: Set<string>, b: Set<string>) => {
  let shared = 0;
  for (const x of a) if (b.has(x)) shared++;
  return shared / (a.size + b.size - shared || 1);
};

export function repeatFinder<V>() {
  const seen: {
    words: Set<string>;
    pairs: Set<string>;
    options: string[];
    value: V;
  }[] = [];
  const shape = (q: Pick<Question, "question_text" | "options">) => {
    const w = normalizeQuestionText(q.question_text).split(" ");
    return {
      words: new Set(w),
      pairs: new Set(w.slice(1).map((x, i) => `${w[i]} ${x}`)),
      options: OPTION_LABELS.map((l) => normalizeOption(q.options[l])),
    };
  };
  return {
    /** The value stored with the earlier question this one repeats, if any. */
    find(q: Pick<Question, "question_text" | "options">): V | undefined {
      const s = shape(q);
      return seen.find(
        (e) =>
          e.options.filter((o) => s.options.includes(o)).length >= 3 &&
          overlap(e.words, s.words) >= 0.8 &&
          (s.pairs.size === 0 || overlap(e.pairs, s.pairs) >= 0.7),
      )?.value;
    },
    add(q: Pick<Question, "question_text" | "options">, value: V) {
      seen.push({ ...shape(q), value });
    },
  };
}

export function normalizeDifficulty(v: unknown): Difficulty | undefined {
  if (typeof v !== "string") return undefined;
  const key = v.trim().toLowerCase().replace(/\s+/g, " ");
  return DIFFICULTIES.find((d) => d.toLowerCase() === key);
}

// --- Validation -------------------------------------------------------------------------

const requiredText = (name: string, max: number) =>
  z
    .string({ error: `${name} is required` })
    .trim()
    .min(1, `${name} must not be empty`)
    .max(max, `${name} is too long (max ${max} characters)`);

// Accept {A..D} (any key case) or a 4-item array; anything else is flagged with a precise reason.
const optionsSchema = z.unknown().transform((value, ctx): Options => {
  let entries: [string, unknown][];
  if (Array.isArray(value)) {
    entries = value.map((v, i) => [OPTION_LABELS[i] ?? `#${i + 1}`, v]);
  } else if (value && typeof value === "object") {
    entries = Object.entries(value).map(([k, v]) => [
      k.trim().toUpperCase(),
      v,
    ]);
  } else {
    ctx.addIssue({
      code: "custom",
      message: "Options are required: an object with keys A, B, C and D",
    });
    return z.NEVER;
  }

  if (entries.length !== 4) {
    ctx.addIssue({
      code: "custom",
      message: `Exactly 4 options are required (found ${entries.length})`,
    });
    return z.NEVER;
  }
  const keys = entries.map(([k]) => k).sort();
  if (keys.join() !== OPTION_LABELS.join()) {
    ctx.addIssue({
      code: "custom",
      message: `Options must be labelled A, B, C and D (found ${keys.join(", ")})`,
    });
    return z.NEVER;
  }

  const options = {} as Options;
  const seen = new Map<string, OptionLabel>();
  for (const [k, v] of entries) {
    const label = k as OptionLabel;
    if (typeof v !== "string" || !v.trim()) {
      ctx.addIssue({
        code: "custom",
        path: [label],
        message: `Option ${label} must not be empty`,
      });
      continue;
    }
    if (v.trim().length > LIMITS.option) {
      ctx.addIssue({
        code: "custom",
        path: [label],
        message: `Option ${label} is too long`,
      });
      continue;
    }
    options[label] = v.trim();
  }
  for (const label of OPTION_LABELS) {
    if (options[label] === undefined) continue;
    const norm = normalizeOption(options[label]);
    const first = seen.get(norm);
    if (first) {
      ctx.addIssue({
        code: "custom",
        path: [label],
        message: `Option ${label} duplicates option ${first} ("${options[label]}")`,
      });
    } else seen.set(norm, label);
  }
  return options;
});

// Exactly one label. "a", "(B)", " C " are accepted; arrays, "A,C", "A and C" are not.
const correctOptionSchema = z.preprocess(
  (v) =>
    typeof v === "string"
      ? v.trim().replace(/^\(?([a-d])\)?$/i, (_, l) => l.toUpperCase())
      : v,
  z.enum(OPTION_LABELS, { error: "Must be exactly one of A, B, C or D" }),
);

const questionSchema = z.object({
  question_text: requiredText("Question text", LIMITS.questionText),
  options: optionsSchema,
  correct_option: correctOptionSchema,
  explanation: requiredText("Explanation", LIMITS.explanation),
  question_type: z
    .unknown()
    .optional()
    .transform((t) =>
      QUESTION_TYPES.includes(t as (typeof QUESTION_TYPES)[number])
        ? (t as (typeof QUESTION_TYPES)[number])
        : "other",
    ),
  topic_tag: z
    .unknown()
    .optional()
    .transform((t) =>
      typeof t === "string" && t.trim() ? t.trim().slice(0, 100) : null,
    ),
  source_type: z.unknown().optional(),
  source_ref: z
    .unknown()
    .optional()
    .transform((t) =>
      typeof t === "string" && t.trim() ? t.trim().slice(0, 200) : null,
    ),
});

export function validateQuestion(
  raw: unknown,
  index: number,
  sourceType: SourceType | "from_model",
): { question?: Question; errors: FieldError[] } {
  const r = questionSchema.safeParse(raw);
  if (!r.success) {
    const errors = r.error.issues.map((i) => ({
      index,
      field: i.path.length ? i.path.join(".") : "question",
      message: i.message,
    }));
    return { errors };
  }
  const { source_type, ...q } = r.data;
  const resolved: SourceType =
    sourceType === "from_model"
      ? source_type === "reference_based"
        ? "reference_based"
        : "generated"
      : sourceType;
  return { question: { ...q, source_type: resolved }, errors: [] };
}

// Pull JSON out of pasted model output: tolerates ```json fences and surrounding prose.
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : text).trim();
  try {
    return JSON.parse(body);
  } catch {
    const start = body.search(/[[{]/);
    const end = Math.max(body.lastIndexOf("}"), body.lastIndexOf("]"));
    if (start === -1 || end <= start)
      throw new Error("No JSON found. Paste the JSON output.");
    try {
      return JSON.parse(body.slice(start, end + 1));
    } catch (e) {
      throw new Error(`Invalid JSON: ${(e as Error).message}`);
    }
  }
}

export function readQuestionArray(
  input: unknown,
): { meta: ParseResult["meta"]; items: unknown[] } | { error: string } {
  const root = input as Record<string, unknown> | unknown[] | null;
  const items = Array.isArray(root)
    ? root
    : root && typeof root === "object"
      ? root.questions
      : undefined;
  if (!Array.isArray(items))
    return { error: 'Expected a JSON object with a "questions" array.' };
  if (items.length === 0) return { error: "The questions array is empty." };
  if (items.length > LIMITS.questionsPerSet)
    return {
      error: `Too many questions (max ${LIMITS.questionsPerSet} per import).`,
    };

  const meta: ParseResult["meta"] = {};
  if (root && !Array.isArray(root)) {
    if (typeof root.exam_name === "string" && root.exam_name.trim())
      meta.exam_name = root.exam_name.trim().slice(0, 100);
    if (typeof root.topic === "string" && root.topic.trim())
      meta.topic = root.topic.trim().slice(0, 100);
    meta.difficulty = normalizeDifficulty(root.difficulty);
  }
  return { meta, items };
}

// Strict parse used by the server for imports and AI output. Invalid items are reported,
// never silently fixed; duplicates within the set are rejected.
export function parseQuestionSet(
  input: string | unknown,
  sourceType: SourceType | "from_model",
): ParseResult {
  let data: unknown;
  try {
    data = typeof input === "string" ? extractJson(input) : input;
  } catch (e) {
    return {
      meta: {},
      questions: [],
      total: 0,
      errors: [{ index: null, field: "json", message: (e as Error).message }],
    };
  }
  const read = readQuestionArray(data);
  if ("error" in read) {
    return {
      meta: {},
      questions: [],
      total: 0,
      errors: [{ index: null, field: "questions", message: read.error }],
    };
  }

  const questions: Question[] = [];
  const errors: FieldError[] = [];
  const repeats = repeatFinder<number>();
  read.items.forEach((raw, index) => {
    const r = validateQuestion(raw, index, sourceType);
    if (!r.question) {
      errors.push(...r.errors);
      return;
    }
    const dupOf = repeats.find(r.question);
    if (dupOf !== undefined) {
      errors.push({
        index,
        field: "question_text",
        message: `Duplicate of question ${dupOf + 1}`,
      });
      return;
    }
    repeats.add(r.question, index);
    questions.push(r.question);
  });
  return { meta: read.meta, questions, errors, total: read.items.length };
}

export function formatFieldError(e: FieldError): string {
  return e.index === null
    ? e.message
    : `Question ${e.index + 1} · ${e.field}: ${e.message}`;
}
