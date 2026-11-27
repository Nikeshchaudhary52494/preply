"use client";

import { useMemo, useState, useTransition } from "react";
import { createImportedTest } from "@/app/(app)/import/actions";
import {
  DifficultySelect,
  ExamInput,
  TopicInput,
} from "@/components/test-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type Difficulty,
  extractJson,
  type FieldError,
  formatFieldError,
  OPTION_LABELS,
  type Options,
  questionKey,
  readQuestionArray,
  validateQuestion,
} from "@/lib/questions/schema";
import { selectClass } from "@/lib/utils";

// Editable form of one pasted question. Anything the source got wrong stays visible here
// (empty strings, odd option counts) so the user can fix it instead of it being dropped.
type Draft = {
  question_text: string;
  options: Options;
  correct_option: string;
  explanation: string;
  question_type?: string;
  topic_tag?: string;
  optionsFound: number;
  optionsEdited: boolean;
};

const str = (v: unknown) =>
  typeof v === "string" ? v : v == null ? "" : String(v);

function toDraft(raw: unknown): Draft {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  let opts: unknown[] = [];
  if (Array.isArray(r.options)) opts = r.options;
  else if (r.options && typeof r.options === "object") {
    const byKey = Object.fromEntries(
      Object.entries(r.options).map(([k, v]) => [k.trim().toUpperCase(), v]),
    );
    opts = Object.keys(byKey)
      .sort()
      .map((k) => byKey[k]);
  }
  return {
    question_text: str(r.question_text),
    options: {
      A: str(opts[0]),
      B: str(opts[1]),
      C: str(opts[2]),
      D: str(opts[3]),
    },
    correct_option: str(r.correct_option)
      .trim()
      .toUpperCase()
      .replace(/^\((.)\)$/, "$1"),
    explanation: str(r.explanation),
    question_type:
      typeof r.question_type === "string" ? r.question_type : undefined,
    topic_tag: typeof r.topic_tag === "string" ? r.topic_tag : undefined,
    optionsFound: opts.length,
    optionsEdited: false,
  };
}

const draftToRaw = (d: Draft) => ({
  question_text: d.question_text,
  options: d.options,
  correct_option: d.correct_option,
  explanation: d.explanation,
  question_type: d.question_type,
  topic_tag: d.topic_tag,
});

function validateDrafts(drafts: Draft[]): FieldError[][] {
  const seen = new Map<string, number>();
  return drafts.map((d, i) => {
    const { question, errors } = validateQuestion(
      draftToRaw(d),
      i,
      "user_imported",
    );
    if (d.optionsFound !== 4 && !d.optionsEdited) {
      errors.push({
        index: i,
        field: "options",
        message: `The source had ${d.optionsFound} options. Edit them to exactly four.`,
      });
    }
    if (question) {
      const key = questionKey(question);
      const first = seen.get(key);
      if (first !== undefined) {
        errors.push({
          index: i,
          field: "question_text",
          message: `Duplicate of question ${first + 1}`,
        });
      } else seen.set(key, i);
    }
    return errors;
  });
}

type Meta = {
  exam_name: string;
  topic: string;
  difficulty: Difficulty;
  duration_minutes: number;
};

export function QuestionJsonImporter({
  exams,
  topics,
  initialMeta,
}: {
  exams: string[];
  topics: string[];
  initialMeta?: Partial<Meta>;
}) {
  const [text, setText] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [meta, setMeta] = useState<Meta>({
    exam_name: initialMeta?.exam_name ?? "",
    topic: initialMeta?.topic ?? "",
    difficulty: initialMeta?.difficulty ?? "Hard",
    duration_minutes: initialMeta?.duration_minutes ?? 0,
  });
  const [serverErrors, setServerErrors] = useState<FieldError[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const [pending, startTransition] = useTransition();

  const errors = useMemo(
    () => (drafts ? validateDrafts(drafts) : []),
    [drafts],
  );
  const invalidCount = errors.filter((e) => e.length).length;

  function parse() {
    setParseError(null);
    setServerErrors([]);
    try {
      const read = readQuestionArray(extractJson(text));
      if ("error" in read) return setParseError(read.error);
      const next = read.items.map(toDraft);
      setDrafts(next);
      setIdempotencyKey(crypto.randomUUID());
      setMeta((m) => ({
        exam_name: read.meta.exam_name ?? m.exam_name,
        topic: read.meta.topic ?? m.topic,
        difficulty: read.meta.difficulty ?? m.difficulty,
        duration_minutes: m.duration_minutes || next.length,
      }));
    } catch (e) {
      setParseError((e as Error).message);
    }
  }

  function update(i: number, patch: Partial<Draft>) {
    setDrafts(
      (ds) => ds && ds.map((d, j) => (j === i ? { ...d, ...patch } : d)),
    );
  }

  function submit() {
    if (!drafts) return;
    startTransition(async () => {
      const res = await createImportedTest({
        idempotencyKey,
        ...meta,
        questions: drafts.map(draftToRaw),
      });
      if (res?.errors) setServerErrors(res.errors);
    });
  }

  const metaValid =
    meta.exam_name.trim() && meta.topic.trim() && meta.duration_minutes >= 1;

  if (!drafts) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Paste questions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Label htmlFor="json">Question JSON</Label>
          <Textarea
            id="json"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={14}
            className="font-mono text-xs"
            placeholder={
              '{\n  "exam_name": "SSC CGL",\n  "topic": "English",\n  "difficulty": "Hard",\n  "questions": [ ... ]\n}'
            }
          />
          {parseError && (
            <p role="alert" className="text-destructive text-sm">
              {parseError}
            </p>
          )}
          <Button onClick={parse} disabled={!text.trim()}>
            Parse and preview
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Test details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="exam_name">Exam</Label>
            <ExamInput
              id="exam_name"
              exams={exams}
              value={meta.exam_name}
              onChange={(e) => setMeta({ ...meta, exam_name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="topic">Subject / topic</Label>
            <TopicInput
              id="topic"
              topics={topics}
              value={meta.topic}
              onChange={(e) => setMeta({ ...meta, topic: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="difficulty">Difficulty</Label>
            <DifficultySelect
              id="difficulty"
              value={meta.difficulty}
              onChange={(e) =>
                setMeta({ ...meta, difficulty: e.target.value as Difficulty })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="duration">Total duration (minutes)</Label>
            <Input
              id="duration"
              type="number"
              min={1}
              max={360}
              value={meta.duration_minutes || ""}
              onChange={(e) =>
                setMeta({ ...meta, duration_minutes: Number(e.target.value) })
              }
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm">
          {drafts.length} question{drafts.length === 1 ? "" : "s"}
          {invalidCount ? (
            <span className="text-destructive">
              {" "}
              · {invalidCount} need fixing
            </span>
          ) : (
            <span className="text-muted-foreground"> · all valid</span>
          )}
        </p>
        <Button variant="outline" size="sm" onClick={() => setDrafts(null)}>
          Back to paste
        </Button>
      </div>

      <ol className="space-y-4">
        {drafts.map((d, i) => (
          <li key={i}>
            <DraftEditor
              index={i}
              draft={d}
              errors={errors[i]}
              onChange={(patch) => update(i, patch)}
              onRemove={() => setDrafts(drafts.filter((_, j) => j !== i))}
            />
          </li>
        ))}
      </ol>

      {serverErrors.length > 0 && (
        <div
          role="alert"
          className="border-destructive/40 bg-destructive/10 rounded-md border p-3 text-sm"
        >
          <ul className="text-destructive list-inside list-disc">
            {serverErrors.map((e, i) => (
              <li key={i}>{formatFieldError(e)}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="bg-background/95 sticky bottom-0 flex items-center gap-3 border-t py-3">
        <Button
          onClick={submit}
          disabled={pending || invalidCount > 0 || !metaValid || !drafts.length}
        >
          {pending ? "Creating test…" : `Create test (${drafts.length})`}
        </Button>
        <p className="text-muted-foreground text-xs">
          Imported questions don&apos;t use AI credits.
        </p>
      </div>
    </div>
  );
}

function DraftEditor({
  index,
  draft,
  errors,
  onChange,
  onRemove,
}: {
  index: number;
  draft: Draft;
  errors: FieldError[];
  onChange: (patch: Partial<Draft>) => void;
  onRemove: () => void;
}) {
  const id = (f: string) => `q${index}-${f}`;
  const errorFor = (field: string) =>
    errors.filter(
      (e) =>
        e.field === field ||
        (field === "options" && e.field.startsWith("options")),
    );

  return (
    <Card className={errors.length ? "border-destructive/50" : undefined}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">
          Question {index + 1}{" "}
          {errors.length ? (
            <Badge variant="destructive">Needs fixing</Badge>
          ) : (
            <Badge variant="secondary">Valid</Badge>
          )}
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={onRemove}>
          Remove
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={id("text")}>Question</Label>
          <Textarea
            id={id("text")}
            value={draft.question_text}
            onChange={(e) => onChange({ question_text: e.target.value })}
            aria-invalid={errorFor("question_text").length > 0}
          />
          <FieldErrors errors={errorFor("question_text")} />
        </div>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-1.5 text-sm font-medium">Options</legend>
          {OPTION_LABELS.map((l) => (
            <div key={l} className="flex items-center gap-2">
              <Label htmlFor={id(l)} className="w-5 shrink-0">
                {l}
              </Label>
              <Input
                id={id(l)}
                value={draft.options[l]}
                onChange={(e) =>
                  onChange({
                    options: { ...draft.options, [l]: e.target.value },
                    optionsEdited: true,
                  })
                }
                aria-invalid={errors.some((e) => e.field === `options.${l}`)}
              />
            </div>
          ))}
        </fieldset>
        <FieldErrors errors={errorFor("options")} />
        <div className="space-y-1.5">
          <Label htmlFor={id("correct")}>Correct option</Label>
          <select
            id={id("correct")}
            value={draft.correct_option}
            onChange={(e) => onChange({ correct_option: e.target.value })}
            className={`${selectClass} max-w-32`}
            aria-invalid={errorFor("correct_option").length > 0}
          >
            <option value="">Choose…</option>
            {OPTION_LABELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <FieldErrors errors={errorFor("correct_option")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={id("explanation")}>Explanation</Label>
          <Textarea
            id={id("explanation")}
            value={draft.explanation}
            onChange={(e) => onChange({ explanation: e.target.value })}
            aria-invalid={errorFor("explanation").length > 0}
          />
          <FieldErrors errors={errorFor("explanation")} />
        </div>
        <FieldErrors errors={errors.filter((e) => e.field === "question")} />
      </CardContent>
    </Card>
  );
}

function FieldErrors({ errors }: { errors: FieldError[] }) {
  if (!errors.length) return null;
  return (
    <ul className="text-destructive text-sm">
      {errors.map((e, i) => (
        <li key={i}>{e.message}</li>
      ))}
    </ul>
  );
}
