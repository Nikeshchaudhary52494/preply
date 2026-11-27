"use client";

import { ChevronLeft, ChevronRight, Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { saveAnswers, submitTest } from "@/app/(focus)/tests/[id]/actions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  OPTION_LABELS,
  type OptionLabel,
  type Options,
} from "@/lib/questions/schema";
import { cn } from "@/lib/utils";

type Answer = { selected: OptionLabel | null; marked: boolean };
export type RunnerQuestion = {
  id: string;
  position: number;
  text: string;
  options: Options;
};
type SaveStatus = "saved" | "saving" | "retrying" | "offline";

const SAVE_DEBOUNCE_MS = 400;
const RETRY_MS = 3000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function TestRunner({
  sessionId,
  title,
  questions,
  initial,
  deadline,
  serverNow,
}: {
  sessionId: string;
  title: string;
  questions: RunnerQuestion[];
  initial: Record<string, Answer>;
  deadline: number;
  serverNow: number;
}) {
  const router = useRouter();
  const storageKey = `mcq:pending:${sessionId}`;
  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(
      questions.map((q) => [
        q.id,
        initial[q.id] ?? { selected: null, marked: false },
      ]),
    ),
  );
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [submitState, setSubmitState] = useState<
    "idle" | "submitting" | "offline"
  >("idle");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [now, setNow] = useState(serverNow);

  // Unsaved answers, mirrored to localStorage so a refresh or network drop loses nothing.
  const pending = useRef<Record<string, Answer>>({});
  const inFlight = useRef<Promise<void> | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  const retry = useRef<ReturnType<typeof setTimeout>>(undefined);
  const submitted = useRef(false);

  function persist() {
    try {
      if (Object.keys(pending.current).length)
        localStorage.setItem(storageKey, JSON.stringify(pending.current));
      else localStorage.removeItem(storageKey);
    } catch {
      // Storage unavailable (private mode): answers still save to the server.
    }
  }

  async function flush(): Promise<void> {
    if (inFlight.current) return inFlight.current;
    const batch = { ...pending.current };
    const ids = Object.keys(batch);
    if (!ids.length) return setStatus("saved");

    setStatus("saving");
    const run = (async (): Promise<boolean> => {
      const res = await saveAnswers(
        sessionId,
        ids.map((id) => ({ id, ...batch[id] })),
      ).catch(() => ({ error: "network" as const }));

      if ("ok" in res) {
        // Only drop entries that weren't changed again while this request was in flight.
        for (const id of ids)
          if (pending.current[id] === batch[id]) delete pending.current[id];
        persist();
        setStatus(Object.keys(pending.current).length ? "saving" : "saved");
        return true;
      }
      if (res.error === "already_submitted" || res.error === "time_expired") {
        pending.current = {};
        persist();
        void finish();
        return false;
      }
      setStatus(navigator.onLine ? "retrying" : "offline");
      clearTimeout(retry.current);
      retry.current = setTimeout(() => void flush(), RETRY_MS);
      return false;
    })();
    inFlight.current = run.then(() => undefined);
    const ok = await run;
    inFlight.current = null;
    // Answers changed while the request was in flight: save them too.
    if (ok && Object.keys(pending.current).length) {
      clearTimeout(debounce.current);
      debounce.current = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS);
    }
  }

  function queue(id: string, answer: Answer) {
    if (submitted.current) return;
    setAnswers((a) => ({ ...a, [id]: answer }));
    pending.current[id] = answer;
    persist();
    setStatus("saving");
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS);
  }

  // Submit once. Used by the confirm dialog, the timer, and server-reported expiry.
  async function finish() {
    if (submitted.current) return;
    submitted.current = true;
    setConfirmOpen(false);
    setSubmitState("submitting");
    clearTimeout(debounce.current);
    for (let i = 0; i < 3 && Object.keys(pending.current).length; i++) {
      await flush();
      if (Object.keys(pending.current).length) await sleep(500);
    }
    try {
      const res = await submitTest(sessionId);
      if (res?.error) {
        if (res.error === "not_found") return router.replace("/dashboard");
        submitted.current = false;
        setSubmitState("idle");
        toast.error("Couldn't submit. Please try again.");
      }
    } catch {
      submitted.current = false;
      setSubmitState("offline");
    }
  }

  // Restore answers that never reached the server, then retry them.
  useEffect(() => {
    try {
      const stored = JSON.parse(
        localStorage.getItem(storageKey) ?? "{}",
      ) as Record<string, Answer>;
      const known = Object.fromEntries(
        Object.entries(stored).filter(([id]) => id in initial),
      );
      if (Object.keys(known).length) {
        pending.current = known;
        // Syncing from an external store (localStorage) after mount, by design.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAnswers((a) => ({ ...a, ...known }));
        void flush();
      }
    } catch {
      // ignore unreadable storage
    }
    const onOnline = () => {
      void flush();
      if (!submitted.current && Date.now() > deadline) void finish();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (Object.keys(pending.current).length) e.preventDefault();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onBeforeUnload);
      clearTimeout(debounce.current);
      clearTimeout(retry.current);
    };
    // Mount-only: handlers read refs, not render state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Countdown display, corrected for the browser/server clock difference.
  useEffect(() => {
    const offset = serverNow - Date.now();
    const tick = () => setNow(Date.now() + offset);
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [serverNow]);

  const remaining = Math.max(0, deadline - now);
  const expired = remaining <= 0;
  useEffect(() => {
    if (expired) void finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired]);

  const q = questions[index];
  const a = answers[q.id];
  const answeredCount = Object.values(answers).filter((x) => x.selected).length;
  const markedCount = Object.values(answers).filter((x) => x.marked).length;

  const statusText =
    submitState === "submitting"
      ? "Submitting…"
      : submitState === "offline"
        ? "You're offline. The test will submit when you reconnect."
        : {
            saved: "All answers saved",
            saving: "Saving…",
            retrying: "Couldn't save. Retrying…",
            offline:
              "Offline. Answers are kept on this device and will sync when you reconnect.",
          }[status];

  function go(i: number) {
    setIndex(Math.min(questions.length - 1, Math.max(0, i)));
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <header className="bg-background sticky top-0 z-10 flex items-center justify-between gap-3 border-b py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{title}</p>
          <p className="text-muted-foreground text-xs" aria-live="polite">
            {statusText}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <TestTimer remainingMs={remaining} />
          <Button
            onClick={() => setConfirmOpen(true)}
            disabled={submitState === "submitting"}
          >
            Submit
          </Button>
        </div>
      </header>

      <div className="grid flex-1 content-start gap-6 lg:grid-cols-[1fr_15rem]">
        <section aria-labelledby="question-heading" className="space-y-5">
          <h2 id="question-heading" className="text-muted-foreground text-sm">
            Question {index + 1} of {questions.length}
            {a.marked && (
              <span className="ml-2 inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <Flag className="size-3.5" aria-hidden /> Marked for review
              </span>
            )}
          </h2>
          <p className="text-foreground text-lg leading-relaxed whitespace-pre-wrap">
            {q.text}
          </p>

          <fieldset className="space-y-2">
            <legend className="sr-only">
              Options for question {index + 1}
            </legend>
            {OPTION_LABELS.map((label) => (
              <AnswerOption
                key={label}
                name={`q-${q.id}`}
                label={label}
                text={q.options[label]}
                checked={a.selected === label}
                onSelect={() => queue(q.id, { ...a, selected: label })}
              />
            ))}
          </fieldset>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => go(index - 1)}
              disabled={index === 0}
            >
              <ChevronLeft aria-hidden /> Previous
            </Button>
            <Button
              variant="outline"
              onClick={() => queue(q.id, { ...a, marked: !a.marked })}
              aria-pressed={a.marked}
            >
              <Flag aria-hidden /> {a.marked ? "Unmark" : "Mark for review"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => queue(q.id, { ...a, selected: null })}
              disabled={!a.selected}
            >
              Clear answer
            </Button>
            <Button
              onClick={() => go(index + 1)}
              disabled={index === questions.length - 1}
              className="ml-auto"
            >
              Next <ChevronRight aria-hidden />
            </Button>
          </div>
        </section>

        <aside aria-label="Question navigator" className="space-y-3">
          <p className="text-sm">
            {answeredCount} of {questions.length} answered
          </p>
          <div className="grid grid-cols-8 gap-2 sm:grid-cols-10 lg:grid-cols-5">
            {questions.map((item, i) => {
              const s = answers[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(i)}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Question ${i + 1}: ${s.selected ? "answered" : "not answered"}${s.marked ? ", marked for review" : ""}`}
                  className={cn(
                    "relative flex size-9 items-center justify-center rounded-md border text-sm",
                    s.selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "hover:bg-muted",
                    i === index &&
                      "ring-ring ring-offset-background ring-2 ring-offset-2",
                  )}
                >
                  {i + 1}
                  {s.marked && (
                    <Flag
                      className="absolute -top-1.5 -right-1.5 size-3.5 fill-amber-400 text-amber-700"
                      aria-hidden
                    />
                  )}
                </button>
              );
            })}
          </div>
          <ul className="text-muted-foreground space-y-1 text-xs">
            <li className="flex items-center gap-2">
              <span
                className="bg-primary inline-block size-3 rounded-sm"
                aria-hidden
              />{" "}
              Answered
            </li>
            <li className="flex items-center gap-2">
              <span
                className="inline-block size-3 rounded-sm border"
                aria-hidden
              />{" "}
              Not answered
            </li>
            <li className="flex items-center gap-2">
              <Flag
                className="size-3 fill-amber-400 text-amber-700"
                aria-hidden
              />{" "}
              Marked for review
            </li>
          </ul>
        </aside>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit test?</AlertDialogTitle>
            <AlertDialogDescription>
              {answeredCount} of {questions.length} answered ·{" "}
              {questions.length - answeredCount} unanswered · {markedCount}{" "}
              marked for review. You can&apos;t change answers after submitting.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep going</AlertDialogCancel>
            <Button
              onClick={() => void finish()}
              disabled={submitState === "submitting"}
            >
              Submit test
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AnswerOption({
  name,
  label,
  text,
  checked,
  onSelect,
}: {
  name: string;
  label: OptionLabel;
  text: string;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <label
      className={cn(
        "has-[:focus-visible]:ring-ring/50 flex cursor-pointer items-start gap-3 rounded-2xl border p-4 has-[:focus-visible]:ring-3",
        checked ? "border-foreground bg-lime" : "hover:bg-muted",
      )}
    >
      <input
        type="radio"
        name={name}
        value={label}
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium",
          checked
            ? "border-foreground bg-foreground text-background"
            : "bg-background",
        )}
        aria-hidden
      >
        {label}
      </span>
      <span className="pt-0.5 text-base whitespace-pre-wrap">{text}</span>
    </label>
  );
}

function TestTimer({ remainingMs }: { remainingMs: number }) {
  const total = Math.ceil(remainingMs / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const text = `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  const low = total <= 60;
  return (
    <div
      role="timer"
      aria-label={`Time remaining: ${h ? `${h} hours ` : ""}${m} minutes ${s} seconds`}
      className={cn(
        "rounded-md border px-2.5 py-1 font-mono text-base tabular-nums",
        low && "border-destructive text-destructive",
      )}
    >
      {low && <span className="sr-only">Less than a minute left. </span>}
      {text}
    </div>
  );
}
