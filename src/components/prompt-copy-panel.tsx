"use client";

import { Copy, ExternalLink } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// Self-generation fallback: the same prompt the app uses internally, ready to paste into
// any external AI tool. The JSON it returns is imported (and validated) like AI output.
export function PromptCopyPanel({
  prompt,
  importHref,
}: {
  prompt: string;
  importHref: string;
}) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success("Prompt copied");
    } catch {
      toast.error("Couldn't copy automatically. Select the text and copy it.");
    }
  }

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="space-y-1">
        <h3 className="font-medium">Generate questions yourself</h3>
        <ol className="text-muted-foreground list-inside list-decimal space-y-0.5 text-sm">
          <li>Copy the prompt below.</li>
          <li>Paste it into ChatGPT, Gemini or another AI tool.</li>
          <li>Copy the JSON it returns and paste it on the Import page.</li>
        </ol>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="self-prompt">Prompt</Label>
        <Textarea
          id="self-prompt"
          readOnly
          value={prompt}
          rows={10}
          className="font-mono text-xs"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={copy}>
          <Copy aria-hidden /> Copy prompt
        </Button>
        <a
          href="https://chatgpt.com/"
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "outline" })}
        >
          Open ChatGPT <ExternalLink aria-hidden />
        </a>
        <a
          href="https://gemini.google.com/app"
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "outline" })}
        >
          Open Gemini <ExternalLink aria-hidden />
        </a>
        <Link
          href={importHref}
          className={buttonVariants({ variant: "ghost" })}
        >
          Paste questions →
        </Link>
      </div>
      <p className="text-muted-foreground text-xs">
        External AI tools may charge you for their usage. That cost isn&apos;t
        billed by this app, and imported questions don&apos;t use generation
        credits. Imported questions get the same quality checks as ones we
        generate.
      </p>
    </div>
  );
}
