import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function getMyProfile() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("display_name, email, avatar_url, timezone")
    .eq("id", user.id)
    .single();
  if (error) throw new Error(`profile lookup failed: ${error.code}`);
  return data;
}
