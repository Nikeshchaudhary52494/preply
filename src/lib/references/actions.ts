"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Remove an upload (row + stored object). RLS limits both to the caller's own files.
export async function deleteReferenceFile(
  id: string,
): Promise<{ ok: boolean }> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { data: file } = await supabase
    .from("reference_files")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle();
  if (!file) return { ok: false };
  await supabase.storage.from("reference-files").remove([file.storage_path]);
  const { error } = await supabase
    .from("reference_files")
    .delete()
    .eq("id", id);
  return { ok: !error };
}
