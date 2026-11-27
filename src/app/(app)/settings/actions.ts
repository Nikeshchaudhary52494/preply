"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type FormState = { ok?: boolean; error?: string } | null;

export async function updateTimezone(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const tz = z
    .string()
    .trim()
    .min(1)
    .max(64)
    .safeParse(formData.get("timezone"));
  if (!tz.success) return { error: "Choose a time zone." };

  // Postgres is the authority on valid zones (a trigger rejects unknown names).
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ timezone: tz.data })
    .eq("id", user.id);
  if (error) {
    return {
      error:
        error.message === "invalid_timezone"
          ? "That time zone isn't recognised."
          : "Couldn't save. Please try again.",
    };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

// Policy: deleting an account permanently deletes the auth user, which cascades to the
// profile, tests, attempts, private questions, credit ledger and file records; stored
// upload objects are removed first. Nothing is kept or anonymized.
export async function deleteAccount(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  if (formData.get("confirm") !== "DELETE")
    return { error: "Type DELETE to confirm." };

  const admin = createAdminClient();
  const files = await admin.storage
    .from("reference-files")
    .list(user.id, { limit: 1000 });
  if (files.data?.length) {
    await admin.storage
      .from("reference-files")
      .remove(files.data.map((f) => `${user.id}/${f.name}`));
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    log.error("account.delete_failed", { userId: user.id, code: error.code });
    return {
      error:
        "We couldn't delete your account. Please try again or contact support.",
    };
  }
  log.info("account.deleted", { userId: user.id });

  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
