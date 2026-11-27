import { Medal } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

export type LeaderRow = {
  rank: number;
  name: string;
  score: number;
  maxScore: number;
  seconds: number;
  isMe: boolean;
  extra?: string;
};

// Ranked by marks, then faster time. The signed-in user's row is highlighted.
export function LeaderboardTable({
  rows,
  empty,
}: {
  rows: LeaderRow[];
  empty: string;
}) {
  if (!rows.length)
    return <p className="text-muted-foreground text-sm">{empty}</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-16">Rank</TableHead>
          <TableHead>Candidate</TableHead>
          <TableHead className="text-right">Marks</TableHead>
          <TableHead className="text-right">Time</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow
            key={i}
            className={cn(r.isMe && "bg-lime/60 hover:bg-lime/70")}
          >
            <TableCell className="font-semibold tabular-nums">
              <span className="inline-flex items-center gap-1">
                {r.rank <= 3 && (
                  <Medal className="text-brand-ink size-4" aria-hidden />
                )}
                {r.rank}
              </span>
            </TableCell>
            <TableCell>
              {r.name}
              {r.isMe && (
                <span className="ml-2 text-xs font-semibold">(you)</span>
              )}
              {r.extra && (
                <span className="text-muted-foreground ml-2 text-xs">
                  {r.extra}
                </span>
              )}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {r.score} / {r.maxScore}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatDuration(r.seconds)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
