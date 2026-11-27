import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { todayIn } from "@/lib/analytics/calendar";
import { formatAccuracy, formatDate } from "@/lib/format";
import { getMyProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { startRevision } from "./actions";

export const metadata: Metadata = { title: "Weekly revision" };

const MAX_PER_SESSION = 50;
const one = (v: string | string[] | undefined) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, 100) : undefined;

export default async function RevisionPage(props: PageProps<"/revision">) {
  const sp = await props.searchParams;
  const exam = one(sp.exam);
  const topic = one(sp.topic);

  const supabase = await createClient();
  await supabase.rpc("finalize_expired_tests");
  const [profile, all, filtered, past] = await Promise.all([
    getMyProfile(),
    supabase.rpc("revision_eligible"),
    supabase.rpc("revision_eligible", { p_exam: exam, p_topic: topic }),
    supabase.rpc("test_history", { p_type: "revision", p_limit: 5 }),
  ]);
  const everything = all.data ?? [];
  const eligible = filtered.data ?? [];

  // Exam · topic groups with counts, for the filter chips.
  const counts = new Map<string, number>();
  for (const e of everything) {
    const key = `${e.exam_name}\u0000${e.topic}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const groups = [...counts].map(([key, n]) => {
    const [examName, topicName] = key.split("\u0000");
    return { examName, topicName, n };
  });

  const today = todayIn(profile.timezone);
  const whenWrong = (iso: string) => {
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: profile.timezone,
    }).format(new Date(iso));
    const days = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
    return days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
  };
  const n = eligible.length;
  const selection =
    exam && topic
      ? `${exam} · ${topic}`
      : groups.length === 1
        ? `${groups[0].examName} · ${groups[0].topicName}`
        : "All topics";

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Weekly revision</h1>
        <p className="text-muted-foreground text-sm">
          Questions you got wrong in the last 7 days. Answer one correctly here
          and it&apos;s cleared.
        </p>
      </div>

      {!everything.length ? (
        <section className="bg-muted space-y-3 rounded-[2rem] p-8 text-center">
          <h2 className="text-xl font-bold tracking-tight">
            Nothing to revise this week
          </h2>
          <p className="text-muted-foreground text-sm">
            {sp.empty ? "There are no questions for that selection. " : ""}
            No wrong answers from the last 7 days. Take a test to find what to
            work on.
          </p>
          <Link href="/tests/new" className={buttonVariants()}>
            Create a test
          </Link>
        </section>
      ) : (
        <>
          <section className="bg-lime flex flex-wrap items-end justify-between gap-6 rounded-[2rem] p-6 sm:p-8">
            <div>
              <p className="text-sm font-medium">{selection}</p>
              <p className="mt-1 text-lg">
                <span className="text-5xl font-bold tracking-tight tabular-nums">
                  {n}
                </span>{" "}
                question{n === 1 ? "" : "s"} to revise
              </p>
              <p className="text-foreground/70 mt-1 text-sm">
                About {Math.min(n, MAX_PER_SESSION)} min · free · your original
                answers stay as they were
              </p>
            </div>
            <form action={startRevision}>
              <input
                type="hidden"
                name="idempotency_key"
                value={crypto.randomUUID()}
              />
              {exam && <input type="hidden" name="exam" value={exam} />}
              {topic && <input type="hidden" name="topic" value={topic} />}
              <Button type="submit" size="lg" disabled={!n}>
                Start revision
              </Button>
            </form>
          </section>

          {groups.length > 1 && (
            <nav aria-label="Filter by topic" className="flex flex-wrap gap-2">
              <Chip href="/revision" active={!exam && !topic}>
                All ({everything.length})
              </Chip>
              {groups.map((g) => (
                <Chip
                  key={`${g.examName}-${g.topicName}`}
                  href={`/revision?${new URLSearchParams({ exam: g.examName, topic: g.topicName })}`}
                  active={exam === g.examName && topic === g.topicName}
                >
                  {g.examName} · {g.topicName} ({g.n})
                </Chip>
              ))}
            </nav>
          )}

          {n > 0 && (
            <details className="group rounded-3xl border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-sm font-medium">
                See the {n} question{n === 1 ? "" : "s"}
                <ChevronDown
                  className="text-muted-foreground size-4 transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <ul className="divide-y border-t">
                {eligible.slice(0, MAX_PER_SESSION).map((e) => (
                  <li
                    key={e.queue_id}
                    className="flex items-center gap-4 px-5 py-3 text-sm"
                  >
                    <span
                      className="min-w-0 flex-1 truncate"
                      title={e.question_text}
                    >
                      {e.question_text}
                    </span>
                    <span className="text-muted-foreground shrink-0 text-xs">
                      {whenWrong(e.last_attempt_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      {past.data?.length ? (
        <section className="space-y-3">
          <h2 className="text-lg font-bold tracking-tight">
            Previous revision tests
          </h2>
          <ul className="divide-y rounded-3xl border">
            {past.data.map((r) => (
              <li key={r.id}>
                <Link
                  href={
                    r.status === "submitted"
                      ? `/results/${r.id}`
                      : `/tests/${r.id}`
                  }
                  className="hover:bg-muted/50 flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <span>
                    {formatDate(
                      r.submitted_at ?? r.created_at,
                      profile.timezone,
                    )}
                    <span className="text-muted-foreground">
                      {" "}
                      · {r.question_count} questions
                    </span>
                  </span>
                  {r.status === "submitted" ? (
                    <Badge variant="secondary">
                      {formatAccuracy(r.accuracy)} corrected
                    </Badge>
                  ) : (
                    <Badge variant="outline">Not finished</Badge>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full px-3.5 py-1.5 text-sm transition-colors",
        active
          ? "bg-lime text-foreground font-semibold"
          : "bg-muted text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}
