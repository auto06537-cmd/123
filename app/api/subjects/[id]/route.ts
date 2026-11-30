import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { NextRequest, NextResponse } from "next/server";
import { positiveInt } from "../../schedules/data";
import { subjectInput, subjectYearsInput } from "../input";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:write");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  const id = positiveInt(params.id);
  if (!id) return NextResponse.json({ error: "รหัสวิชาไม่ถูกต้อง" }, { status: 400 });
  const body = await req.json().catch(() => null);
  const years = subjectYearsInput(body);
  if (years === null) return NextResponse.json({ error: "ชั้นปีไม่ถูกต้อง" }, { status: 400 });

  return prisma.$transaction(async (tx) => {
    const current = await tx.subject.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ error: "ไม่พบรายวิชา" }, { status: 404 });

    const data = subjectInput(body, current);
    if (!data) return NextResponse.json({ error: "ข้อมูลวิชาหรือรูปแบบจับคู่ไม่ถูกต้อง" }, { status: 400 });
    if (years?.length && await tx.classGroupSubject.findFirst({
      where: { subjectId: id, classGroup: { year: { notIn: years } } },
      select: { classGroupId: true },
    })) {
      return NextResponse.json({ error: "มีบางกลุ่มกำหนดให้ต้องเรียนวิชานี้ กรุณาแก้รายการวิชาของกลุ่มก่อนจำกัดชั้นปี" }, { status: 409 });
    }
    const updated = await tx.subject.update({ where: { id }, data });
    if (years !== undefined) {
      await tx.subjectYear.deleteMany({ where: { subjectId: id } });
      if (years.length) await tx.subjectYear.createMany({ data: years.map(year => ({ subjectId: id, year })) });
    }
    return NextResponse.json(updated);
  });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:write");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  const id = positiveInt(params.id);
  if (!id) return NextResponse.json({ error: "รหัสวิชาไม่ถูกต้อง" }, { status: 400 });

  return prisma.$transaction(async (tx) => {
    if (!await tx.subject.findUnique({ where: { id } })) {
      return NextResponse.json({ error: "ไม่พบรายวิชา" }, { status: 404 });
    }
    if (await tx.classGroupSubject.findFirst({ where: { subjectId: id }, select: { classGroupId: true } })) {
      return NextResponse.json({ error: "วิชานี้อยู่ในรายการที่กลุ่มต้องเรียน กรุณานำออกจากรายการของกลุ่มก่อนลบ" }, { status: 409 });
    }
    await tx.schedule.deleteMany({ where: { subjectId: id } });
    await tx.lockedSlot.deleteMany({ where: { subjectId: id } });
    await tx.subject.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  });
}
