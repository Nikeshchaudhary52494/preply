import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Opens the caller's own upload through a 5-minute signed URL (the bucket is private).
export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/reference-files/[id]/file">,
) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });

  const supabase = await createClient();
  const { data: file } = await supabase
    .from("reference_files")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle();
  if (!file) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { data } = await supabase.storage
    .from("reference-files")
    .createSignedUrl(file.storage_path, 300);
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
