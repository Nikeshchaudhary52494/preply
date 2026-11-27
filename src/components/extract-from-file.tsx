"use client";

import { useState, useTransition } from "react";
import { extractionPrompt } from "@/app/(app)/import/actions";
import { PromptCopyPanel } from "@/components/prompt-copy-panel";
import { ReferenceFileUploader } from "@/components/reference-file-uploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ReferenceSummary } from "@/lib/references/process";

// Questions in a PDF/image -> extraction prompt for an external AI tool -> paste JSON above.
export function ExtractFromFile({ files }: { files: ReferenceSummary[] }) {
  const [fileId, setFileId] = useState("");
  const [count, setCount] = useState(25);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <details className="rounded-lg border p-4">
      <summary className="cursor-pointer font-medium">
        Have questions in a PDF or image?
      </summary>
      <div className="mt-4 space-y-4">
        <p className="text-muted-foreground text-sm">
          Upload it to get a prompt that converts its questions to JSON. Run the
          prompt in your own AI tool and paste the result above. (To have us
          extract them for you, use Create test with the file and choose
          &ldquo;Extract the MCQs it already contains&rdquo;; that uses
          credits.)
        </p>
        <ReferenceFileUploader
          initialFiles={files}
          withMode={false}
          onSelectedChange={setFileId}
        />
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="extract-count">
              About how many questions are in it?
            </Label>
            <Input
              id="extract-count"
              type="number"
              min={1}
              max={200}
              value={count}
              onChange={(e) => setCount(e.target.valueAsNumber)}
              className="w-32"
            />
          </div>
          <Button
            type="button"
            disabled={!fileId || pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await extractionPrompt({ fileId, count });
                if (res.error) setError(res.error);
                else setPrompt(res.prompt ?? null);
              })
            }
          >
            {pending ? "Preparing…" : "Get extraction prompt"}
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        {prompt && <PromptCopyPanel prompt={prompt} importHref="/import" />}
      </div>
    </details>
  );
}
