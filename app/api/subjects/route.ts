import { denyUnlessAdmin } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { resolveBusinessWorkspace } from "@/lib/workspace-session";
import { subjectInput, subjectYearsInput } from "./input";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await denyUnlessAdmin(req);
  if (denied) return denied;
  const scope = await resolveBusinessWorkspace(req);
  if ("error" in scope) return scope.error;
  const { prisma } = scope;

  const subjects = await prisma.subject.findMany({ orderBy: { code: "asc" }, include: { eligibleYears: { select: { year: true }, orderBy: { year: "asc" } } } });
  return NextResponse.json(subjects);
}

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin(req);
  if (denied) return denied;
  const scope = await resolveBusinessWorkspace(req);
  if ("error" in scope) return scope.error;
  const { prisma } = scope;

  try {
    const body = await req.json().catch(() => null);
    const data = subjectInput(body);
    const years = subjectYearsInput(body);
    if (years === null) return NextResponse.json({ error: "เลือกชั้นปีได้เฉพาะ ปวช.1 ถึง ปวช.3" }, { status: 400 });
    if (!data) return NextResponse.json({ error: "ข้อมูลวิชาหรือรูปแบบจับคู่ไม่ถูกต้อง" }, { status: 400 });

    const subject = await prisma.$transaction(async tx => {
      const created = await tx.subject.create({ data });
      if (years?.length) {
        await tx.subjectYear.createMany({ data: years.map(year => ({ subjectId: created.id, year })) });
      }
      return created;
    });
    return NextResponse.json(subject, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "รหัสวิชานี้มีอยู่ในระบบแล้ว" }, { status: 409 });
    }
    return NextResponse.json({ error: "ไม่สามารถบันทึกข้อมูลวิชาได้ในขณะนี้" }, { status: 500 });
  }
}
