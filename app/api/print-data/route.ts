import { calendarNote, isMonday } from "@/lib/school-calendar";
import { positiveInt, scheduleForGroup } from "../schedules/data";
import { denyUnlessAdmin } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { resolveBusinessWorkspace } from "@/lib/workspace-session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await denyUnlessAdmin(req);
  if (denied) return denied;
  const scope = await resolveBusinessWorkspace(req);
  if ("error" in scope) return scope.error;
  const { prisma } = scope;

  const { searchParams } = new URL(req.url);
  const classGroupId = positiveInt(searchParams.get("classGroupId"));
  const week = searchParams.get("week") ?? undefined;
  if (week !== undefined && !isMonday(week)) return NextResponse.json({ error: "เลือกวันที่เริ่มสัปดาห์เป็นวันจันทร์" }, { status: 400 });

  if (!classGroupId) {
    return NextResponse.json({ error: "ต้องระบุ classGroupId" }, { status: 400 });
  }

  const classGroup = await prisma.classGroup.findUnique({
    where: { id: classGroupId },
  });

  if (!classGroup) return NextResponse.json({ error: "ไม่พบกลุ่มเรียน" }, { status: 404 });
  const calendarNotes = Object.fromEntries([1, 2, 3, 4, 5].map(day => [day, calendarNote(classGroup, day, week)]));
  const storedSchedules = await prisma.schedule.findMany({
    where: scheduleForGroup(classGroupId),
    include: {
      subject: true,
      room: true,
      period: true,
      teacher: true,
    },
    orderBy: [{ dayOfWeek: "asc" }, { period: { periodNo: "asc" } }],
  });

  const periods = await prisma.period.findMany({
    orderBy: { periodNo: "asc" },
  });

  const schedules = storedSchedules.filter(row => !calendarNotes[row.dayOfWeek]);

  // สรุปวิชาและจำนวนคาบ
  const subjectSummary: Record<number, { subject: { code: string; name: string; isCommon: boolean }; theory: number; practice: number; credit: number; total: number }> = {};
  for (const s of schedules) {
    if (!subjectSummary[s.subjectId]) {
      subjectSummary[s.subjectId] = {
        subject: { code: s.subject.code, name: s.subject.name, isCommon: s.subject.isCommon },
        theory: 0, practice: 0, credit: 0, total: 0,
      };
    }
    subjectSummary[s.subjectId].total++;
  }

  return NextResponse.json({
    classGroup,
    schedules,
    periods,
    subjectSummary: Object.values(subjectSummary),
    totalPeriods: schedules.length,
    calendarNotes,
  });
}
