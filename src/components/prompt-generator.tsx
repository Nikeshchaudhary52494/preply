"use client";

import { useActionState, useState } from "react";
import { importPrompt } from "@/app/(app)/import/actions";
import { PromptCopyPanel } from "@/components/prompt-copy-panel";
import {
  DifficultySelect,
  ExamInput,
  TopicInput,
} from "@/components/test-fields";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitWithoutReset } from "@/lib/forms";

// Step 1 of importing: build the question prompt to run in ChatGPT, Gemini or similar.
export function PromptGenerator() {
  const [state, action, pending] = useActionState(importPrompt, null);
  // Controlled form state; submitted without React's automatic reset (see lib/forms).
  const [v, setV] = useState({
    exam_name: "",
    topic: "",
    count: "25",
    difficulty: "Hard",
    instructions: "",
  });
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV({ ...v, [k]: e.target.value });
  const errors = state && "errors" in state ? state.errors : {};

  return (
    <Card>
      <CardHeader>
        <CardTitle>1. Get a prompt for ChatGPT or Gemini</CardTitle>
        <CardDescription>
          Choose what to practise. You&apos;ll get the same prompt this app uses
          for AI generation. Run it in ChatGPT, Gemini or any AI tool, then
          paste the JSON it returns in step 2. No credits used.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={submitWithoutReset(action)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pg-exam">Exam</Label>
              <ExamInput
                id="pg-exam"
                name="exam_name"
                value={v.exam_name}
                onChange={set("exam_name")}
              />
              {errors.exam_name && (
                <p className="text-destructive text-sm">{errors.exam_name}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pg-topic">Subject / topic</Label>
              <TopicInput
                id="pg-topic"
                name="topic"
                value={v.topic}
                onChange={set("topic")}
              />
              {errors.topic && (
                <p className="text-destructive text-sm">{errors.topic}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pg-count">Number of questions</Label>
              <Input
                id="pg-count"
                name="count"
                type="number"
                min={1}
                max={100}
                required
                value={v.count}
                onChange={set("count")}
              />
              {errors.count && (
                <p className="text-destructive text-sm">{errors.count}</p>
              )}
              <p className="text-muted-foreground text-xs">
                Chat tools work best with up to 25 per prompt.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pg-difficulty">Difficulty</Label>
              <DifficultySelect
                id="pg-difficulty"
                name="difficulty"
                value={v.difficulty}
                onChange={set("difficulty")}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pg-instructions">
              Topic focus or exclusions (optional)
            </Label>
            <Textarea
              id="pg-instructions"
              name="instructions"
              maxLength={1000}
              value={v.instructions}
              onChange={set("instructions")}
              placeholder="e.g. Only idioms and one-word substitution"
            />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? "Preparing…" : "Get prompt"}
          </Button>
        </form>
        {state && "prompt" in state && (
          <PromptCopyPanel prompt={state.prompt} importHref="#paste-json" />
        )}
      </CardContent>
    </Card>
  );
}
