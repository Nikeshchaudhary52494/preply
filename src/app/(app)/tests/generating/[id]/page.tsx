import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PromptCopyPanel } from "@/components/prompt-copy-panel";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { JobInput } from "@/lib/ai/jobs";
import { importHref, selfGenerationPrompt } from "@/lib/ai/self-generation";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { GenerationProgress } from "./progress";

export const metadata: Metadata = { title: "Generating test" };

const FAILURES: Record<string, string> = {
  provider_timeout: "The question service took too long to respond.",
  provider_error: "The question service is having problems right now.",
  invalid_output: "The generated questions didn't pass our quality checks.",
  duplicates:
    "We couldn't write enough questions you haven't already seen. Try a different topic focus.",
  reference_unavailable: "The reference file couldn't be used.",
  ai_disabled: "AI generation is switched off right now.",
  timeout: "Generation didn't finish in time.",
};

export default async function GeneratingPage(
  props: PageProps<"/tests/generating/[id]">,
) {
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireUser();

  await createAdminClient().rpc("fail_stale_generation_jobs", {
    p_user_id: user.id,
  });
  const supabase = await createClient();
  const { data: job } = await supabase
    .from("generation_jobs")
    .select(
      "id, input, status, requested_count, accepted_count, error_code, test_session_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (!job) notFound();
  const input = job.input as JobInput;
  const title = `${input.exam_name} · ${input.topic}`;

  if (job.status === "completed" && job.test_session_id) {
    if (job.accepted_count >= job.requested_count)
      redirect(`/tests/${job.test_session_id}`);
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>Your test is ready, with fewer questions</CardTitle>
          <CardDescription>
            {title}: {job.accepted_count} of {job.requested_count} questions
            passed our checks. You were only charged for {job.accepted_count};
            the rest was refunded.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Link
            href={`/tests/${job.test_session_id}`}
            className={buttonVariants()}
          >
            Go to test
          </Link>
          <Link
            href="/tests/new"
            className={buttonVariants({ variant: "outline" })}
          >
            Create another
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (job.status === "failed") {
    const prompt = await selfGenerationPrompt(user.id, input);
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>We couldn&apos;t generate this test</CardTitle>
            <CardDescription>
              {title}.{" "}
              {FAILURES[job.error_code ?? ""] ?? "Something went wrong."} No
              test was created and your credits have been refunded.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/tests/new" className={buttonVariants()}>
              Try again
            </Link>
          </CardContent>
        </Card>
        <PromptCopyPanel prompt={prompt} importHref={importHref(input)} />
      </div>
    );
  }

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle>Generating your test</CardTitle>
        <CardDescription>
          {title} · {input.difficulty} · {job.requested_count} questions
        </CardDescription>
      </CardHeader>
      <CardContent>
        <GenerationProgress jobId={job.id} requested={job.requested_count} />
      </CardContent>
    </Card>
  );
}
