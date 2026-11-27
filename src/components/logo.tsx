import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

// App mark: a lime "answered" badge next to the wordmark.
export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-lg font-bold tracking-tight",
        className,
      )}
    >
      <span
        className="bg-lime ring-lime-strong flex size-7 items-center justify-center rounded-full ring-1"
        aria-hidden
      >
        <Check className="size-4" strokeWidth={3} />
      </span>
      MCQ Practice
    </span>
  );
}
