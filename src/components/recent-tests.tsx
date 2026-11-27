import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatAccuracy, formatDateTime } from "@/lib/format";

type Row = {
  id: string;
  exam_name: string;
  topic: string;
  difficulty: string;
  status: string;
  test_type: string;
  question_count: number;
  accuracy: number | null;
  score: number | null;
  max_score: number | null;
  created_at: string;
  submitted_at: string | null;
};

export function testHref(t: { id: string; status: string }) {
  return t.status === "submitted" ? `/results/${t.id}` : `/tests/${t.id}`;
}

export function StatusBadge({ status }: { status: string }) {
  if (status === "submitted") return null;
  return (
    <Badge variant="secondary">
      {status === "in_progress" ? "In progress" : "Not started"}
    </Badge>
  );
}

export function RecentTests({
  tests,
  timeZone,
}: {
  tests: Row[];
  timeZone: string;
}) {
  return (
    <ul className="divide-y">
      {tests.map((t) => (
        <li key={t.id}>
          <Link
            href={testHref(t)}
            className="hover:bg-muted/50 -mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {t.exam_name} · {t.topic}
              </p>
              <p className="text-muted-foreground text-xs">
                {formatDateTime(t.submitted_at ?? t.created_at, timeZone)} ·{" "}
                {t.question_count} Qs ·{" "}
                {t.test_type === "revision" ? "Revision" : t.difficulty}
              </p>
            </div>
            {t.status === "submitted" ? (
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold tabular-nums">
                  {Number(t.score)} / {Number(t.max_score)}
                </p>
                <p className="text-muted-foreground text-xs">
                  {formatAccuracy(t.accuracy)} accuracy
                </p>
              </div>
            ) : (
              <StatusBadge status={t.status} />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
