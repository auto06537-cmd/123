import { NextRequest, NextResponse } from "next/server";
import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { positiveInt, scheduleForGroup, scheduleInclude, scheduleOrder } from "../../data";

export const dynamic = "force-dynamic";

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  const scope = await authorizeWorkspaceAccess(req, "workspace:write");
  if (!scope.ok) return scope.error;

  const rawGroup = req.nextUrl.searchParams.get("classGroupId");
  const classGroupId = positiveInt(rawGroup);
  if (rawGroup !== null && !classGroupId) return reply({ error: "รหัสกลุ่มเรียนไม่ถูกต้อง" }, 400);

  const { prisma } = scope;
  try {
    if (classGroupId) {
      const schedules = await prisma.schedule.findMany({
        where: scheduleForGroup(classGroupId),
        include: { ...scheduleInclude, teacher: { select: { name: true } } },
        orderBy: scheduleOrder,
      });
      return reply({ schedules });
    }

    const [groups, periods, rooms] = await Promise.all([
      prisma.classGroup.findMany({ select: { id: true, name: true, year: true }, orderBy: [{ year: "asc" }, { name: "asc" }] }),
      prisma.period.findMany({ select: { id: true, periodNo: true, startTime: true, endTime: true, isLunch: true }, orderBy: { periodNo: "asc" } }),
      prisma.room.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    return reply({ groups, periods, rooms, hasLegacyTools: scope.role === "LEGACY_ADMIN" });
  } catch {
    return reply({ error: "โหลดข้อมูลสำหรับย้ายคาบไม่ได้ กรุณาลองใหม่" }, 503);
  }
}
