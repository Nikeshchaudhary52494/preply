import "server-only";
import { getProvider } from "@/lib/ai/config";
import { withRetry } from "@/lib/ai/providers";
import { log } from "@/lib/log";
import {
  EXTRACTION_MESSAGES,
  ExtractionError,
  extractImage,
  extractPdf,
} from "@/lib/references/extract";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const BUCKET = "reference-files";
export const RETENTION_DAYS = 90;

export type ReferenceSummary = {
  id: string;
  filename: string;
  status: "uploaded" | "processing" | "ready" | "failed";
  error: string | null;
  pages: number | null;
  preview: string | null;
};

// Extract once and store the text, so generation reuses it instead of re-sending the file.
export async function processReferenceFile(
  fileId: string,
  userId: string,
): Promise<ReferenceSummary | null> {
  const admin = createAdminClient();
  const { data: file } = await admin
    .from("reference_files")
    .select("*")
    .eq("id", fileId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!file) return null;

  await admin
    .from("reference_files")
    .update({ processing_status: "processing", processing_error: null })
    .eq("id", fileId);
  let update: {
    processing_status: "ready" | "failed";
    extracted_text?: string;
    page_count?: number;
    processing_error?: string;
  };
  try {
    const { data: blob, error } = await admin.storage
      .from(BUCKET)
      .download(file.storage_path);
    if (error || !blob) throw new ExtractionError("corrupted");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const result =
      file.mime_type === "application/pdf"
        ? await extractPdf(bytes)
        : await withRetry(
            () => extractImage(getProvider(), bytes, file.mime_type),
            1,
          );
    update = {
      processing_status: "ready",
      extracted_text: result.text,
      page_count: result.pages,
    };
  } catch (e) {
    const code = e instanceof ExtractionError ? e.code : "internal";
    if (code === "internal")
      log.error("reference.process_failed", {
        fileId,
        error: (e as Error).message,
      });
    update = {
      processing_status: "failed",
      processing_error:
        EXTRACTION_MESSAGES[code] ?? EXTRACTION_MESSAGES.internal,
    };
  }
  await admin.from("reference_files").update(update).eq("id", fileId);
  log.info("reference.processed", {
    fileId,
    status: update.processing_status,
    pages: update.page_count,
  });
  return {
    id: file.id,
    filename: file.original_filename,
    status: update.processing_status,
    error: update.processing_error ?? null,
    pages: update.page_count ?? null,
    preview: update.extracted_text?.slice(0, 800) ?? null,
  };
}

// Retention: uploads older than RETENTION_DAYS are removed (run lazily on each new upload).
export async function purgeExpiredReferences(userId: string) {
  const admin = createAdminClient();
  const cutoff = new Date(
    Date.now() - RETENTION_DAYS * 86_400_000,
  ).toISOString();
  const { data: old } = await admin
    .from("reference_files")
    .select("id, storage_path")
    .eq("user_id", userId)
    .lt("created_at", cutoff);
  if (!old?.length) return;
  await admin.storage.from(BUCKET).remove(old.map((f) => f.storage_path));
  await admin
    .from("reference_files")
    .delete()
    .in(
      "id",
      old.map((f) => f.id),
    );
}

// The caller's recent uploads for pickers (RLS-scoped client).
export async function listMyReferences(): Promise<ReferenceSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("reference_files")
    .select(
      "id, original_filename, processing_status, processing_error, page_count, extracted_text",
    )
    .order("created_at", { ascending: false })
    .limit(10);
  return (data ?? []).map((f) => ({
    id: f.id,
    filename: f.original_filename,
    status: f.processing_status as ReferenceSummary["status"],
    error: f.processing_error,
    pages: f.page_count,
    preview: f.extracted_text?.slice(0, 800) ?? null,
  }));
}
