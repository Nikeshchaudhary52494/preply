import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getCredits } from "@/lib/credits";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const LABELS = {
  grant: "Granted",
  reserve: "Reserved",
  consume: "Used",
  refund: "Refunded",
  admin_adjustment: "Adjustment",
} as const;

export async function CreditUsage({ timeZone }: { timeZone: string }) {
  const supabase = await createClient();
  const [{ balance, costPerQuestion }, { data: rows }] = await Promise.all([
    getCredits(),
    supabase
      .from("credit_transactions")
      .select("id, amount, event_type, description, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <Card id="credits">
      <CardHeader>
        <CardTitle>Credits</CardTitle>
        <CardDescription>
          {balance} credits available · AI generation costs {costPerQuestion}{" "}
          per question. Imports, retakes, revision and reviewing history are
          free.
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {rows?.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Event</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(r.created_at, timeZone)}
                  </TableCell>
                  <TableCell>
                    {LABELS[r.event_type as keyof typeof LABELS] ??
                      r.event_type}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.amount > 0 ? `+${r.amount}` : r.amount}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {r.description}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-muted-foreground text-sm">
            No credit activity yet.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
