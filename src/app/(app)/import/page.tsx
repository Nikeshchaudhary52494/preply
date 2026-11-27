import type { Metadata } from "next";
import { ExtractFromFile } from "@/components/extract-from-file";
import { PromptGenerator } from "@/components/prompt-generator";
import { QuestionJsonImporter } from "@/components/question-json-importer";
import { listMyReferences } from "@/lib/references/process";
import { normalizeDifficulty } from "@/lib/questions/schema";

export const metadata: Metadata = { title: "Import questions" };

export default async function ImportPage(props: PageProps<"/import">) {
  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) =>
    typeof v === "string" ? v.slice(0, 100) : undefined;
  const files = await listMyReferences();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Import questions</h1>
        <p className="text-muted-foreground text-sm">
          Make questions with ChatGPT, Gemini or any AI tool and practise them
          here. Every question is checked for four distinct options, one correct
          answer and an explanation, and you can fix problems before creating
          the test. Imports never use credits.
        </p>
      </div>
      <PromptGenerator />
      <QuestionJsonImporter
        initialMeta={{
          exam_name: one(sp.exam),
          topic: one(sp.topic),
          difficulty: normalizeDifficulty(one(sp.difficulty)),
        }}
      />
      <ExtractFromFile files={files} />
    </div>
  );
}
