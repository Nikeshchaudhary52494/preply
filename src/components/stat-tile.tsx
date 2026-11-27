import { Card, CardContent } from "@/components/ui/card";

export function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <Card size="sm" className="bg-muted ring-0">
      <CardContent>
        <p className="text-muted-foreground text-xs">{label}</p>
        <p className="text-2xl font-bold tracking-tight tabular-nums">
          {value}
        </p>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </CardContent>
    </Card>
  );
}
