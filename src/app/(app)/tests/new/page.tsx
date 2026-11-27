import type { Metadata } from "next";
import { getProvider } from "@/lib/ai/config";
import { getCatalog } from "@/lib/catalog";
import { ReferenceFileUploader } from "@/components/reference-file-uploader";
import { getCredits } from "@/lib/credits";
import { listMyReferences } from "@/lib/references/process";
import { CreateTestForm } from "./create-test-form";

export const metadata: Metadata = { title: "Create test" };
// Generation runs after the response (after()); give it room within the platform limit.
export const maxDuration = 300;

export default async function CreateTestPage() {
  const [{ exams, topics }, credits, files] = await Promise.all([
    getCatalog(),
    getCredits(),
    listMyReferences(),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Create test</h1>
        <p className="text-muted-foreground text-sm">
          Choose what to practise. Questions are generated and checked before
          your timed test starts. The timer only begins when you press Start.
        </p>
      </div>
      <CreateTestForm
        exams={exams}
        topics={topics}
        balance={credits.balance}
        costPerQuestion={credits.costPerQuestion}
        aiEnabled={getProvider() !== null}
        referencePicker={<ReferenceFileUploader initialFiles={files} />}
      />
    </div>
  );
}
