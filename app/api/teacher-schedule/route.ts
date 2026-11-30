import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { NextRequest, NextResponse } from "next/server";
import { positiveInt, scheduleInclude, scheduleOrder } from "../schedules/data";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:read_draft");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  const { searchParams } = new URL(req.url);
  const teacherId = positiveInt(searchParams.get("teacherId"));

  if (!teacherId) {
    return NextResponse.json({ error: "รหัสครูไม่ถูกต้อง" }, { status: 400 });
  }

  const schedules = await prisma.schedule.findMany({
    where: { teacherId },
    include: scheduleInclude,
    orderBy: scheduleOrder,
  });

  // สรุปจำนวนคาบสอนต่อวัน
  const summary = [1, 2, 3, 4, 5].map((day) => ({
    day,
    count: schedules.filter((s) => s.dayOfWeek === day).length,
  }));

  return NextResponse.json({ schedules, summary, total: schedules.length });
}
