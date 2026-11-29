import { NextResponse, type NextRequest } from "next/server";
import { requestTokenHash } from "./auth";
import { prisma as root } from "./prisma";
import { LEGACY_WORKSPACE_ID, workspacePrisma } from "./workspace-prisma";

export type SessionCookies = Parameters<typeof requestTokenHash>[0];

export async function getWorkspaceSession(req: SessionCookies) {
  const tokenHash = requestTokenHash(req);
  if (!tokenHash) return null;
  const session = await root.adminSession.findUnique({
    where: { tokenHash },
    select: {
      adminId: true, expiresAt: true,
      activeWorkspace: { select: { id: true, name: true, adminOwnerId: true, legacyKey: true, archivedAt: true } },
    },
  });
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;
  const chosen = session.activeWorkspace;
  const active = chosen && !chosen.archivedAt && (chosen.legacyKey === "legacy" || chosen.adminOwnerId === session.adminId)
    ? chosen : { id: LEGACY_WORKSPACE_ID, name: "ชุดงานเดิม" };
  return { tokenHash, adminId: session.adminId, active };
}

export async function resolveBusinessWorkspace(req: NextRequest) {
  try {
    const session = await getWorkspaceSession(req);
    if (!session) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) } as const;
    const workspaceId = session.active.id;
    const expected = req.headers.get("x-timetable-workspace");
    if (expected !== String(workspaceId) && (expected !== null || workspaceId !== LEGACY_WORKSPACE_ID)) {
      return { error: NextResponse.json({ error: "ชุดงานเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่" }, {
        status: 409, headers: { "x-timetable-workspace-mismatch": "1", "Cache-Control": "no-store" },
      }) } as const;
    }
    return { workspaceId, prisma: workspacePrisma(workspaceId) } as const;
  } catch {
    return { error: NextResponse.json({ error: "ไม่สามารถตรวจสอบชุดงานได้" }, { status: 503 }) } as const;
  }
}
