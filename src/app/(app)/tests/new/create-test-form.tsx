"use client";

import { useActionState, useState } from "react";
import { PromptCopyPanel } from "@/components/prompt-copy-panel";
import {
  DifficultySelect,
  ExamInput,
  TopicInput,
} from "@/components/test-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { QUESTION_COUNT } from "@/lib/config";
import { generateTest } from "./actions";

export type ReferenceOption = { id: string; name: string };

export function CreateTestForm({
  exams,
  topics,
  balance,
  costPerQuestion,
  aiEnabled,
  referencePicker,
}: {
  exams: string[];
  topics: string[];
  balance: number;
  costPerQuestion: number;
  aiEnabled: boolean;
  referencePicker?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState(generateTest, null);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [count, setCount] = useState<number>(QUESTION_COUNT.default);
  const [duration, setDuration] = useState<number>(QUESTION_COUNT.default);
  const [durationTouched, setDurationTouched] = useState(false);
  // Controlled so values survive React's form reset after each action.
  const [exam, setExam] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("Hard");
  const [instructions, setInstructions] = useState("");

  const cost = (Number.isFinite(count) ? count : 0) * costPerQuestion;
  const errors = state?.status === "invalid" ? state.errors : {};

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-5">
        <input type="hidden" name="idempotency_key" value={idempotencyKey} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="exam_name" label="Exam" error={errors.exam_name}>
            <ExamInput
              id="exam_name"
              name="exam_name"
              exams={exams}
              value={exam}
              onChange={(e) => setExam(e.target.value)}
            />
          </Field>
          <Field id="topic" label="Subject / topic" error={errors.topic}>
            <TopicInput
              id="topic"
              name="topic"
              topics={topics}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </Field>
          <Field
            id="count"
            label={`Number of questions (${QUESTION_COUNT.min}–${QUESTION_COUNT.max})`}
            error={errors.count}
          >
            <Input
              id="count"
              name="count"
              type="number"
              min={QUESTION_COUNT.min}
              max={QUESTION_COUNT.max}
              required
              value={Number.isFinite(count) ? count : ""}
              onChange={(e) => {
                const n = e.target.valueAsNumber;
                setCount(n);
                if (!durationTouched && Number.isFinite(n))
                  setDuration(Math.max(1, n));
              }}
            />
          </Field>
          <Field id="difficulty" label="Difficulty" error={errors.difficulty}>
            <DifficultySelect
              id="difficulty"
              name="difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            />
          </Field>
          <Field
            id="duration_minutes"
            label="Total test duration (minutes)"
            error={errors.duration_minutes}
          >
            <Input
              id="duration_minutes"
              name="duration_minutes"
              type="number"
              min={1}
              max={360}
              required
              value={Number.isFinite(duration) ? duration : ""}
              onChange={(e) => {
                setDurationTouched(true);
                setDuration(e.target.valueAsNumber);
              }}
            />
          </Field>
        </div>

        <Field
          id="instructions"
          label="Topic focus or exclusions (optional)"
          error={errors.instructions}
        >
          <Textarea
            id="instructions"
            name="instructions"
            maxLength={1000}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="e.g. Focus on idioms and one-word substitution; avoid reading comprehension"
          />
        </Field>

        {referencePicker}
        {errors.reference_file_id && (
          <p className="text-destructive text-sm">{errors.reference_file_id}</p>
        )}

        <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-3 rounded-lg p-3 text-sm">
          <p>
            Estimated cost: <strong>{cost} credits</strong>{" "}
            <span className="text-muted-foreground">
              ({costPerQuestion} per question · you have {balance})
            </span>
          </p>
          {aiEnabled && cost > balance && (
            <p className="text-destructive">
              Not enough credits. You can still generate the questions yourself.
            </p>
          )}
        </div>

        {state?.status === "rate_limited" || state?.status === "error" ? (
          <p role="alert" className="text-destructive text-sm">
            {state.message}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            name="intent"
            value="generate"
            disabled={pending || !aiEnabled}
          >
            {pending ? "Starting…" : "Generate test"}
          </Button>
          <Button
            type="submit"
            name="intent"
            value="prompt"
            variant="outline"
            disabled={pending}
          >
            Get the prompt instead
          </Button>
        </div>
        {!aiEnabled && (
          <p className="text-muted-foreground text-sm">
            AI generation is unavailable right now. You can still generate
            questions yourself and import them.
          </p>
        )}
      </form>

      {state?.status === "insufficient_credits" && (
        <Notice title="You're out of generation credits">
          Generating {count} questions needs {cost} credits and you have{" "}
          {balance}. We didn&apos;t start a generation or charge you.
        </Notice>
      )}
      {state?.status === "ai_unavailable" && (
        <Notice title="AI generation is temporarily unavailable">
          Nothing was charged. You can generate the questions yourself with the
          same prompt we use.
        </Notice>
      )}
      {(state?.status === "insufficient_credits" ||
        state?.status === "ai_unavailable" ||
        state?.status === "prompt") && (
        <PromptCopyPanel prompt={state.prompt} importHref={state.importHref} />
      )}
    </div>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

function Notice({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
    >
      <p className="font-medium">{title}</p>
      <p className="text-muted-foreground mt-1">{children}</p>
    </div>
  );
}
