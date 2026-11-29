import { noClassroomTimetable } from "@/lib/school-calendar";
import { newGenerationSeed, parseGenerationSeed } from "@/lib/schedule-seed";
import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { NextRequest, NextResponse } from "next/server";
import { generateSchedule, saveSchedule } from "@/lib/scheduler";
import { isObject, positiveInt, scheduleForGroup, scheduleInclude, scheduleOrder } from "../schedules/data";

export async function POST(req: NextRequest) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:write");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  const body: unknown = await req.json().catch(() => null);
  const id = isObject(body) ? positiveInt(body.classGroupId) : undefined;
  if (!id) return NextResponse.json({ error: "รหัสกลุ่มเรียนไม่ถูกต้อง" }, { status: 400 });

  const requested = isObject(body) ? body.seed : undefined;
  const supplied = parseGenerationSeed(requested);
  if (requested !== undefined && supplied === undefined) {
    return NextResponse.json({ error: "ค่า seed ต้องเป็นจำนวนเต็มระหว่าง 1 ถึง 2147483647" }, { status: 400 });
  }
  const seed = supplied ?? newGenerationSeed();

  const group = await prisma.classGroup.findUnique({ where: { id } });
  if (!group) return NextResponse.json({ error: "ไม่พบกลุ่มเรียน" }, { status: 404 });

  if (noClassroomTimetable(group)) {
    return NextResponse.json({ ok: true, seed, skipped: true, count: 0, schedules: [] });
  }

  try {
    const assignments = await generateSchedule(id, prisma, seed);
    if (assignments.unplaced.length) {
      return NextResponse.json({ error: "จัดตารางไม่ครบ", seed, unplaced: assignments.unplaced }, { status: 422 });
    }
    await saveSchedule(id, assignments, prisma);
    const schedules = await prisma.schedule.findMany({
      where: scheduleForGroup(id), include: scheduleInclude, orderBy: scheduleOrder,
    });
    return NextResponse.json({ ok: true, seed, count: schedules.length, schedules });
  } catch (error) {
    console.error("Generate error:", error);
    return NextResponse.json({ error: "จัดตารางไม่สำเร็จ", seed }, { status: 500 });
  }
}
