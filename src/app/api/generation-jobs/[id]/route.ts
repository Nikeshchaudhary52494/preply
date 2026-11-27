import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Safe job status for polling: no provider, model, prompt or usage details.
export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/generation-jobs/[id]">,
) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });

  // Jobs that died mid-flight are failed and refunded before we report status.
  await createAdminClient().rpc("fail_stale_generation_jobs", {
    p_user_id: user.id,
  });

  const supabase = await createClient();
  const { data } = await supabase
    .from("generation_jobs")
    .select(
      "id, status, requested_count, accepted_count, error_code, test_session_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
