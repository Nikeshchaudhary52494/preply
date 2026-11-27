import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { processReferenceFile } from "@/lib/references/process";

export const maxDuration = 120;

// Retry text extraction for one of the caller's files.
export async function POST(
  _req: Request,
  ctx: RouteContext<"/api/reference-files/[id]/process">,
) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  const result = await processReferenceFile(id, user.id);
  return result
    ? NextResponse.json(result)
    : NextResponse.json({ error: "not_found" }, { status: 404 });
}
