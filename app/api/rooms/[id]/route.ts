import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { NextRequest, NextResponse } from "next/server";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:write");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  try {
    const body = await req.json();
    const room = await prisma.room.update({
      where: { id: Number(params.id) },
      data: { name: body.name, capacity: Number(body.capacity) || 40 },
    });
    return NextResponse.json(room);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
      return NextResponse.json({ error: "ไม่พบห้องเรียน" }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:write");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  const id = Number(params.id);
  await prisma.schedule.deleteMany({ where: { roomId: id } });
  await prisma.room.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
