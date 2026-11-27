import { NextResponse } from "next/server";
import { getProvider } from "@/lib/ai/config";
import { createAdminClient } from "@/lib/supabase/admin";

// Liveness + dependency check for monitoring. Reveals no configuration details.
export async function GET() {
  const { error } = await createAdminClient()
    .from("credit_settings")
    .select("id")
    .limit(1);
  const body = {
    status: error ? "degraded" : "ok",
    database: !error,
    aiGeneration: getProvider() !== null,
  };
  return NextResponse.json(body, {
    status: error ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
