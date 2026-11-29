import { NextResponse, type NextRequest } from "next/server";
import { requestTokenHash, requestUserTokenHash } from "./auth";
import { prisma as root } from "./prisma";
import { LEGACY_WORKSPACE_ID, workspacePrisma } from "./workspace-prisma";

export type SessionCookies = Parameters<typeof requestTokenHash>[0];

export type AdminWorkspaceSession = {
  kind: "admin";
  tokenHash: string;
  adminId: number;
  active: { id: number; name: string; adminOwnerId?: number | null; legacyKey?: string | null; archivedAt?: Date | null };
};

export type UserWorkspaceSession = {
  kind: "user";
  tokenHash: string;
  userId: number;
  active: { id: number; name: string } | null;
  role: "OWNER" | "EDITOR" | "VIEWER" | "TEACHER" | null;
  teacherId: number | null;
};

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

export async function getAuthenticatedSession(req: SessionCookies): Promise<AdminWorkspaceSession | UserWorkspaceSession | null> {
  const adminSession = await getWorkspaceSession(req);
  if (adminSession) {
    return { kind: "admin", ...adminSession };
  }

  const userTokenHash = requestUserTokenHash?.(req);
  if (!userTokenHash) return null;

  const userSession = await root.userSession.findUnique({
    where: { tokenHash: userTokenHash },
    select: {
      userId: true,
      expiresAt: true,
      activeWorkspace: { select: { id: true, name: true, archivedAt: true } },
    },
  });
  if (!userSession || userSession.expiresAt.getTime() <= Date.now()) return null;

  const chosen = userSession.activeWorkspace;
  if (!chosen || chosen.archivedAt) {
    return { kind: "user", tokenHash: userTokenHash, userId: userSession.userId, active: null, role: null, teacherId: null };
  }

  const [member, teacherAccount] = await Promise.all([
    root.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: chosen.id, userId: userSession.userId } },
      select: { role: true },
    }),
    root.teacherAccount.findUnique({
      where: { workspaceId_userId: { workspaceId: chosen.id, userId: userSession.userId } },
      select: { teacherId: true },
    }),
  ]);

  const role = member?.role === "OWNER" || member?.role === "EDITOR" || member?.role === "VIEWER"
    ? member.role
    : teacherAccount ? "TEACHER" : null;

  return {
    kind: "user",
    tokenHash: userTokenHash,
    userId: userSession.userId,
    active: role ? { id: chosen.id, name: chosen.name } : null,
    role,
    teacherId: teacherAccount?.teacherId ?? null,
  };
}

export async function resolveBusinessWorkspace(req: NextRequest) {
  try {
    const session = await getAuthenticatedSession(req);
    if (!session) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) } as const;
    if (session.kind === "user" && (!session.active || !session.role || session.role === "TEACHER")) {
      return { error: NextResponse.json({ error: "ไม่มีสิทธิ์เข้าถึงชุดงานนี้" }, { status: 403, headers: { "Cache-Control": "no-store" } }) } as const;
    }
    const workspaceId = session.active!.id;
    const expected = req.headers.get("x-timetable-workspace");
    const mismatch = session.kind === "user"
      ? expected !== String(workspaceId)
      : expected !== String(workspaceId) && (expected !== null || workspaceId !== LEGACY_WORKSPACE_ID);
    if (mismatch) {
      return { error: NextResponse.json({ error: "ชุดงานเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่" }, {
        status: 409, headers: { "x-timetable-workspace-mismatch": "1", "Cache-Control": "no-store" },
      }) } as const;
    }
    return { workspaceId, prisma: workspacePrisma(workspaceId) } as const;
  } catch {
    return { error: NextResponse.json({ error: "ไม่สามารถตรวจสอบชุดงานได้" }, { status: 503 }) } as const;
  }
}
