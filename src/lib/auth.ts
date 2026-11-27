import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Verified user for this request (validated by Supabase Auth, not just decoded from the cookie).
// cache() dedupes calls within a single render.
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

// Server-side gate for app pages and server actions. The proxy redirect is only an
// optimistic first check; this is the real one.
export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export const isAdmin = cache(async () => {
  const user = await getUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  return data?.role === "admin";
});

// Server-side gate for admin pages and actions. Non-admins get a 404 (the page "doesn't exist").
export async function requireAdmin() {
  const user = await requireUser();
  if (!(await isAdmin())) notFound();
  return user;
}
