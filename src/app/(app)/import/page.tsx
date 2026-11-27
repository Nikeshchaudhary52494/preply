import type { Metadata } from "next";
import { ExtractFromFile } from "@/components/extract-from-file";
import { QuestionJsonImporter } from "@/components/question-json-importer";
import { listMyReferences } from "@/lib/references/process";
import { getCatalog } from "@/lib/catalog";
import { normalizeDifficulty } from "@/lib/questions/schema";

export const metadata: Metadata = { title: "Import questions" };

export default async function ImportPage(props: PageProps<"/import">) {
  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) =>
    typeof v === "string" ? v.slice(0, 100) : undefined;
  const [{ exams, topics }, files] = await Promise.all([
    getCatalog(),
    listMyReferences(),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Import questions</h1>
        <p className="text-muted-foreground text-sm">
          Paste questions as JSON (for example, the output of the
          self-generation prompt). Each question needs exactly four distinct
          options (A–D), one correct option and an explanation. You can fix
          problems before creating the test.
        </p>
      </div>
      <QuestionJsonImporter
        exams={exams}
        topics={topics}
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
