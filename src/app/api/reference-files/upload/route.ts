import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { UPLOAD } from "@/lib/config";
import { log } from "@/lib/log";
import { detectFileType, EXTENSIONS } from "@/lib/references/detect";
import { EXTRACTION_MESSAGES } from "@/lib/references/extract";
import {
  processReferenceFile,
  purgeExpiredReferences,
} from "@/lib/references/process";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 120;

const fail = (status: number, error: string, message: string) =>
  NextResponse.json({ error, message }, { status });

// Validates size and real file type (magic bytes), stores the file privately under the
// user's folder, then extracts text immediately and returns a preview.
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return fail(401, "unauthorized", "Please sign in again.");

  const admin = createAdminClient();
  const { count } = await admin
    .from("reference_files")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= UPLOAD.uploadsPerHour)
    return fail(
      429,
      "rate_limited",
      "Too many uploads this hour. Try again later.",
    );

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(
      400,
      "interrupted",
      "The upload didn't complete. Please try again.",
    );
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    return fail(400, "missing", "Choose a file to upload.");
  if (file.size > UPLOAD.maxBytes)
    return fail(413, "too_large", EXTRACTION_MESSAGES.too_large);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectFileType(bytes);
  if (!mime) return fail(415, "unsupported", EXTRACTION_MESSAGES.unsupported);

  await purgeExpiredReferences(user.id);

  const path = `${user.id}/${crypto.randomUUID()}.${EXTENSIONS[mime]}`;
  const supabase = await createClient(); // user's own client: storage RLS confines it to their folder
  const { error: uploadError } = await supabase.storage
    .from("reference-files")
    .upload(path, bytes, { contentType: mime, upsert: false });
  if (uploadError) {
    log.error("reference.upload_failed", {
      userId: user.id,
      message: uploadError.message,
    });
    return fail(500, "upload_failed", "The upload failed. Please try again.");
  }

  const { data: row, error } = await admin
    .from("reference_files")
    .insert({
      user_id: user.id,
      storage_path: path,
      original_filename:
        file.name.slice(0, 200) || `upload.${EXTENSIONS[mime]}`,
      mime_type: mime,
      file_size_bytes: file.size,
    })
    .select("id")
    .single();
  if (error || !row) {
    await supabase.storage.from("reference-files").remove([path]);
    return fail(500, "upload_failed", "The upload failed. Please try again.");
  }

  return NextResponse.json(await processReferenceFile(row.id, user.id));
}
