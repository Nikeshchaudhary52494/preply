"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const POLL_MS = 2000;

// Polls job status; when the job finishes the server page renders the outcome.
export function GenerationProgress({
  jobId,
  requested,
}: {
  jobId: string;
  requested: number;
}) {
  const router = useRouter();
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const tick = setInterval(
      () => setElapsed(Math.round((Date.now() - started) / 1000)),
      1000,
    );
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/generation-jobs/${jobId}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const job = await res.json();
        if (job.status === "completed" || job.status === "failed")
          router.refresh();
      } catch {
        // offline: keep polling
      }
    }, POLL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [jobId, router]);

  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
        <div className="bg-brand h-full w-1/3 animate-pulse rounded-full" />
      </div>
      <p className="text-sm">
        Writing and checking {requested} questions…{" "}
        <span className="text-muted-foreground">{elapsed}s</span>
      </p>
      <p className="text-muted-foreground text-xs">
        Every question is checked for four distinct options, one correct answer,
        an explanation and duplicates. Larger tests can take a minute or two.
        You can leave this page; the test will appear on your dashboard.
      </p>
    </div>
  );
}
