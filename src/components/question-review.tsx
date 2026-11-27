import { Check, Minus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { OPTION_LABELS } from "@/lib/questions/schema";
import type { ReviewItem } from "@/lib/tests/result";
import { cn } from "@/lib/utils";

const STATUS = {
  correct: {
    label: "Correct",
    icon: Check,
    className: "border-brand/50 text-brand-ink",
  },
  incorrect: {
    label: "Incorrect",
    icon: X,
    className: "border-destructive/50 text-destructive",
  },
  unanswered: {
    label: "Unanswered",
    icon: Minus,
    className: "text-muted-foreground",
  },
} as const;

// Correctness is shown with text + icon + color, never color alone.
export function QuestionReview({
  item,
  statusLabels,
  children,
}: {
  item: ReviewItem;
  statusLabels?: Partial<Record<ReviewItem["status"], string>>;
  children?: React.ReactNode;
}) {
  const status = STATUS[item.status];
  const Icon = status.icon;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Question {item.position}</h3>
        <Badge variant="outline" className={status.className}>
          <Icon aria-hidden /> {statusLabels?.[item.status] ?? status.label}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="leading-relaxed whitespace-pre-wrap">{item.text}</p>
        <ul className="space-y-2">
          {OPTION_LABELS.map((l) => {
            const isCorrect = item.correct === l;
            const isSelected = item.selected === l;
            return (
              <li
                key={l}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-3 text-sm",
                  isCorrect && "border-brand/60 bg-brand/5",
                  isSelected &&
                    !isCorrect &&
                    "border-destructive/50 bg-destructive/5",
                )}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium">
                  {l}
                </span>
                <span className="flex-1 whitespace-pre-wrap">
                  {item.options[l]}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1 text-xs font-medium">
                  {isCorrect && (
                    <span className="text-brand-ink inline-flex items-center gap-1">
                      <Check className="size-3.5" aria-hidden /> Correct answer
                    </span>
                  )}
                  {isSelected && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1",
                        isCorrect ? "text-brand-ink" : "text-destructive",
                      )}
                    >
                      {isCorrect ? (
                        <Check className="size-3.5" aria-hidden />
                      ) : (
                        <X className="size-3.5" aria-hidden />
                      )}{" "}
                      Your answer
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="bg-muted rounded-2xl p-4 text-sm">
          <p className="mb-1 font-medium">Explanation</p>
          <p className="whitespace-pre-wrap">{item.explanation}</p>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
