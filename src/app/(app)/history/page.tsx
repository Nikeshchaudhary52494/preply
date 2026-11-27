import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge, testHref } from "@/components/recent-tests";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatAccuracy, formatDateTime, formatDuration } from "@/lib/format";
import { getMyProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { selectClass } from "@/lib/utils";

export const metadata: Metadata = { title: "Test history" };

const PAGE_SIZE = 25;
const RESULTS = {
  high: "75% and above",
  mid: "50–75%",
  low: "Below 50%",
  na: "Nothing answered",
} as const;
const TYPES = {
  generated: "AI generated",
  imported: "Imported",
  revision: "Revision",
} as const;

const one = (v: string | string[] | undefined) =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;
const isDate = (v?: string) =>
  v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;

export default async function HistoryPage(props: PageProps<"/history">) {
  const sp = await props.searchParams;
  const q = one(sp.q)?.slice(0, 100);
  const from = isDate(one(sp.from));
  const to = isDate(one(sp.to));
  const result = one(sp.result) as keyof typeof RESULTS | undefined;
  const type = one(sp.type) as keyof typeof TYPES | undefined;
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const supabase = await createClient();
  await supabase.rpc("finalize_expired_tests");
  const [profile, { data: rows }] = await Promise.all([
    getMyProfile(),
    supabase.rpc("test_history", {
      p_search: q,
      p_from: from,
      p_to: to,
      p_result: result && result in RESULTS ? result : undefined,
      p_type: type && type in TYPES ? type : undefined,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
  ]);
  const total = Number(rows?.[0]?.total_count ?? 0);
  const filtered = Boolean(q || from || to || result || type);

  const pageHref = (p: number) => {
    const params = new URLSearchParams(
      Object.entries({ q, from, to, result, type }).filter(([, v]) => v) as [
        string,
        string,
      ][],
    );
    if (p > 1) params.set("page", String(p));
    return `/history?${params}`;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Test history</h1>

      <form
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end"
        role="search"
      >
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="q">Exam or topic</Label>
          <Input id="q" name="q" defaultValue={q} placeholder="Search…" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="from">From</Label>
          <Input id="from" name="from" type="date" defaultValue={from} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="to">To</Label>
          <Input id="to" name="to" type="date" defaultValue={to} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="result">Result</Label>
          <select
            id="result"
            name="result"
            defaultValue={result ?? ""}
            className={selectClass}
          >
            <option value="">Any</option>
            {Object.entries(RESULTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="type">Type</Label>
          <select
            id="type"
            name="type"
            defaultValue={type ?? ""}
            className={selectClass}
          >
            <option value="">Any</option>
            {Object.entries(TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2 lg:col-span-6">
          <Button type="submit">Apply filters</Button>
          {filtered && (
            <Link
              href="/history"
              className={buttonVariants({ variant: "ghost" })}
            >
              Clear
            </Link>
          )}
        </div>
      </form>

      {!rows?.length ? (
        <div className="rounded-lg border p-8 text-center">
          <p className="font-medium">
            {filtered ? "No tests match these filters." : "No tests yet."}
          </p>
          {!filtered && (
            <Link href="/tests/new" className={`${buttonVariants()} mt-3`}>
              Create a test
            </Link>
          )}
        </div>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            {total} test{total === 1 ? "" : "s"}
          </p>
          <div
            className="overflow-x-auto rounded-lg border"
            tabIndex={0}
            role="region"
            aria-label="Test history table"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Exam · topic</TableHead>
                  <TableHead>Difficulty</TableHead>
                  <TableHead className="text-right">Qs</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">Accuracy</TableHead>
                  <TableHead className="text-right">Time</TableHead>
                  <TableHead>
                    <span className="sr-only">Open</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(
                        t.submitted_at ?? t.created_at,
                        profile.timezone,
                      )}
                    </TableCell>
                    <TableCell className="max-w-64 truncate">
                      {t.exam_name} · {t.topic}
                    </TableCell>
                    <TableCell>
                      {t.test_type === "revision" ? "Revision" : t.difficulty}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {t.question_count}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {t.status === "submitted" ? (
                        `${Number(t.score)} / ${Number(t.max_score)}`
                      ) : (
                        <StatusBadge status={t.status} />
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {t.status === "submitted"
                        ? formatAccuracy(t.accuracy)
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {t.time_taken_seconds != null
                        ? formatDuration(t.time_taken_seconds)
                        : formatDuration(t.duration_seconds)}
                    </TableCell>
                    <TableCell>
                      <Link
                        href={testHref(t)}
                        className="text-sm underline-offset-4 hover:underline"
                      >
                        {t.status === "submitted"
                          ? "Review"
                          : t.status === "in_progress"
                            ? "Continue"
                            : "Start"}
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex justify-between">
            {page > 1 ? (
              <Link
                href={pageHref(page - 1)}
                className={buttonVariants({ variant: "outline" })}
              >
                ← Newer
              </Link>
            ) : (
              <span />
            )}
            {page * PAGE_SIZE < total && (
              <Link
                href={pageHref(page + 1)}
                className={buttonVariants({ variant: "outline" })}
              >
                Older →
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}
