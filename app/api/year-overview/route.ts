import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:read_draft");
  if (!authz.ok) return authz.error;
  const { prisma } = authz;

  const { searchParams } = new URL(req.url);
  const year = Number(searchParams.get("year") ?? 1);

  const classGroups = await prisma.classGroup.findMany({
    where: { year },
    orderBy: { name: "asc" },
  });

  const periods = await prisma.period.findMany({
    orderBy: { periodNo: "asc" },
  });

  const groupIds = classGroups.map(g => g.id);

  const schedules = groupIds.length === 0
    ? []
    : await prisma.schedule.findMany({
        where: {
          OR: [
            { classGroupId: { in: groupIds } },
            { groups: { some: { classGroupId: { in: groupIds } } } },
          ],
        },
        include: {
          subject: true,
          room: true,
          period: true,
          groups: { include: { classGroup: true } },
        },
      });

  const lockedSlots = groupIds.length === 0
    ? []
    : await prisma.lockedSlot.findMany({
        where: { classGroupId: { in: groupIds } },
        include: { period: true },
      });

  return NextResponse.json({ classGroups, periods, schedules, lockedSlots });
}
