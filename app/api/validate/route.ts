import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { NextRequest, NextResponse } from "next/server";
import { positiveInt } from "../schedules/data";
import { validateTimetable } from "./validation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:read_draft");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  const { searchParams } = new URL(req.url);
  const rawGroupId = searchParams.get("classGroupId");
  const classGroupId = positiveInt(rawGroupId);
  if (rawGroupId !== null && classGroupId === undefined) {
    return NextResponse.json({ error: "รหัสกลุ่มเรียนไม่ถูกต้อง" }, { status: 400 });
  }

  const result = await validateTimetable(prisma, classGroupId);
  if (!result) return NextResponse.json({ error: "ไม่พบกลุ่มเรียน" }, { status: 404 });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
