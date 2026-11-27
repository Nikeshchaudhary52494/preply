"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setRevisionStatus } from "@/app/(app)/revision/actions";
import { Button } from "@/components/ui/button";

export function RevisionToggle({
  questionId,
  initial,
}: {
  questionId: string;
  initial: "pending" | "mastered" | "archived" | null;
}) {
  const [inList, setInList] = useState(initial === "pending");
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
      <span className="text-muted-foreground">
        {inList
          ? "In your revision list"
          : initial === "mastered"
            ? "Mastered in revision"
            : "Not in your revision list"}
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const { ok } = await setRevisionStatus(questionId, !inList);
            if (!ok)
              return void toast.error("Couldn't update your revision list.");
            setInList(!inList);
            toast.success(
              inList ? "Removed from revision" : "Added to revision",
            );
          })
        }
      >
        {inList ? "Remove from revision" : "Add to revision"}
      </Button>
    </div>
  );
}
