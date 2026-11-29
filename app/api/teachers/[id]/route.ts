import { denyUnlessAdmin } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { resolveBusinessWorkspace } from "@/lib/workspace-session";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const denied = await denyUnlessAdmin(req);
  if (denied) return denied;
  const scope = await resolveBusinessWorkspace(req);
  if ("error" in scope) return scope.error;
  const { prisma } = scope;

  const body = await req.json().catch(() => null);
  const id = Number(params.id);
  if (!body || typeof body.code !== "string" || !body.code.trim() ||
      typeof body.name !== "string" || !body.name.trim() || !Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "ข้อมูลครูไม่ถูกต้อง" }, { status: 400 });
  }
  const { code, name, maxPeriodsPerDay, subjectIds } = body;
  if (subjectIds !== undefined && (!Array.isArray(subjectIds) || subjectIds.length > 500 ||
      subjectIds.some((value: unknown) => typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0))) {
    return NextResponse.json({ error: "รายการรายวิชาไม่ถูกต้อง" }, { status: 400 });
  }
  const uniqueSubjects = subjectIds === undefined ? undefined : [...new Set<number>(subjectIds)];

  try {
    return await prisma.$transaction(async tx => {
      if (uniqueSubjects?.length && await tx.subject.count({ where: { id: { in: uniqueSubjects } } }) !== uniqueSubjects.length) {
        return NextResponse.json({ error: "ไม่พบรายวิชาบางรายการในชุดงาน" }, { status: 422 });
      }
      const teacher = await tx.teacher.update({
        where: { id },
        data: { code, name, maxPeriodsPerDay: Number(maxPeriodsPerDay) || 4 },
      });
      if (uniqueSubjects) {
        await tx.teacherSubject.deleteMany({ where: { teacherId: id } });
        if (uniqueSubjects.length) {
          await tx.teacherSubject.createMany({ data: uniqueSubjects.map(subjectId => ({ teacherId: id, subjectId })) });
        }
      }
      return NextResponse.json(teacher);
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
      return NextResponse.json({ error: "ไม่พบครู" }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const denied = await denyUnlessAdmin(req);
  if (denied) return denied;
  const scope = await resolveBusinessWorkspace(req);
  if ("error" in scope) return scope.error;
  const { prisma } = scope;

  await prisma.teacher.delete({ where: { id: Number(params.id) } });
  return NextResponse.json({ ok: true });
}
