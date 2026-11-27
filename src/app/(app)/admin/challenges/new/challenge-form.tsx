"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  DifficultySelect,
  ExamInput,
  TopicInput,
} from "@/components/test-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitWithoutReset } from "@/lib/forms";
import { createChallenge } from "../../actions";

export function ChallengeForm() {
  const [state, action, pending] = useActionState(createChallenge, null);
  const [v, setV] = useState({
    title: "",
    exam_name: "",
    topic: "",
    difficulty: "Hard",
    duration_minutes: "20",
    audience: "everyone",
    user_email: "",
    questions_json: "",
  });
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV({ ...v, [k]: e.target.value });

  return (
    <form onSubmit={submitWithoutReset(action)} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={120}
          value={v.title}
          onChange={set("title")}
          placeholder="e.g. Polity sprint #1"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="exam_name">Exam</Label>
          <ExamInput
            id="exam_name"
            name="exam_name"
            value={v.exam_name}
            onChange={set("exam_name")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="topic">Subject / topic</Label>
          <TopicInput
            id="topic"
            name="topic"
            value={v.topic}
            onChange={set("topic")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="difficulty">Difficulty</Label>
          <DifficultySelect
            id="difficulty"
            name="difficulty"
            value={v.difficulty}
            onChange={set("difficulty")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="duration_minutes">Duration (minutes)</Label>
          <Input
            id="duration_minutes"
            name="duration_minutes"
            type="number"
            min={1}
            max={360}
            required
            value={v.duration_minutes}
            onChange={set("duration_minutes")}
          />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Who can take it</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="audience"
            value="everyone"
            checked={v.audience === "everyone"}
            onChange={set("audience")}
          />
          Everyone (ranked on the public leaderboards)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="audience"
            value="user"
            checked={v.audience === "user"}
            onChange={set("audience")}
          />
          One user only
        </label>
        {v.audience === "user" && (
          <div className="space-y-1.5 pl-6">
            <Label htmlFor="user_email">User&apos;s email</Label>
            <Input
              id="user_email"
              name="user_email"
              type="email"
              required
              value={v.user_email}
              onChange={set("user_email")}
              className="max-w-sm"
            />
          </div>
        )}
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="questions_json">Questions JSON</Label>
        <Textarea
          id="questions_json"
          name="questions_json"
          required
          rows={12}
          className="font-mono text-xs"
          value={v.questions_json}
          onChange={set("questions_json")}
          placeholder={'{ "questions": [ ... ] }'}
        />
        <p className="text-muted-foreground text-xs">
          Same format as Import. Need questions? Use the{" "}
          <Link href="/import" className="underline">
            prompt generator on the Import page
          </Link>{" "}
          with ChatGPT or Gemini.
        </p>
      </div>

      {state?.errors?.length ? (
        <ul
          role="alert"
          className="border-destructive/40 bg-destructive/10 text-destructive list-inside list-disc rounded-xl border p-3 text-sm"
        >
          {state.errors.slice(0, 20).map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? "Publishing…" : "Publish challenge"}
      </Button>
    </form>
  );
}
