import { NextRequest, NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/auth";
import { resolveBusinessWorkspace } from "@/lib/workspace-session";
import { calendarInput } from "@/lib/school-calendar";
import { readJsonBody, RequestBodyError } from "@/lib/request-json";
import { positiveInt } from "@/app/api/schedules/data";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const denied = await denyUnlessAdmin(req);
  if (denied) return denied;
  const scope = await resolveBusinessWorkspace(req);
  if ("error" in scope) return scope.error;
  const id = positiveInt(params.id);
  if (!id) return NextResponse.json({ error: "รหัสกลุ่มไม่ถูกต้อง" }, { status: 400 });
  try {
    const data = calendarInput(await readJsonBody(req, 8192));
    if (!data) return NextResponse.json({ error: "รูปแบบวันหยุดหรือกฎฝึกงานไม่ถูกต้อง" }, { status: 400 });
    const saved = await scope.prisma.classGroup.updateMany({ where: { id }, data });
    if (!saved.count) return NextResponse.json({ error: "ไม่พบกลุ่มเรียน" }, { status: 404 });
    return NextResponse.json({ ok: true, ...data });
  } catch (error) {
    if (error instanceof RequestBodyError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "บันทึกปฏิทินกลุ่มไม่ได้" }, { status: 500 });
  }
}
