import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:read_draft");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  const rooms = await prisma.room.findMany({ orderBy: { name: "asc" } });
  return NextResponse.json(rooms);
}

export async function POST(req: NextRequest) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:write");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  try {
    const { name, capacity } = await req.json();
    if (!name) return NextResponse.json({ error: "ต้องระบุชื่อห้อง" }, { status: 400 });

    const room = await prisma.room.create({
      data: { name, capacity: Number(capacity) || 40 },
    });
    return NextResponse.json(room, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "ชื่อห้องนี้มีอยู่ในระบบแล้ว" }, { status: 409 });
    }
    return NextResponse.json({ error: "ไม่สามารถบันทึกข้อมูลห้องได้ในขณะนี้" }, { status: 500 });
  }
}
