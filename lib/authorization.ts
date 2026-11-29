import { NextResponse, type NextRequest } from "next/server";
import { getAppOrigin } from "./auth";
import { prisma as root } from "./prisma";
import { workspacePrisma, type WorkspaceQueries } from "./workspace-prisma";
import { getAuthenticatedSession } from "./workspace-session";

export type WorkspaceMemberRole = "OWNER" | "EDITOR" | "VIEWER";
export type WorkspaceRole = WorkspaceMemberRole | "TEACHER" | "LEGACY_ADMIN";
export type WorkspacePermission =
  | "workspace:manage"
  | "workspace:write"
  | "workspace:read"
  | "teacher:read_own";

const ROLE_PERMISSIONS: Record<WorkspaceRole, ReadonlySet<WorkspacePermission>> = {
  LEGACY_ADMIN: new Set(["workspace:manage", "workspace:write", "workspace:read", "teacher:read_own"]),
  OWNER: new Set(["workspace:manage", "workspace:write", "workspace:read", "teacher:read_own"]),
  EDITOR: new Set(["workspace:write", "workspace:read", "teacher:read_own"]),
  VIEWER: new Set(["workspace:read", "teacher:read_own"]),
  TEACHER: new Set(["teacher:read_own"]),
};

export function hasWorkspacePermission(role: WorkspaceRole, permission: WorkspacePermission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export type AuthorizeOptions = {
  workspaceId?: number;
  teacherId?: number | null;
  allowArchived?: boolean;
};

export type AuthorizedWorkspaceContext = {
  ok: true;
  workspaceId: number;
  role: WorkspaceRole;
  actorKind: "admin" | "user";
  actorId: number;
  teacherId: number | null;
  prisma: ReturnType<typeof workspacePrisma> & WorkspaceQueries;
};

export type DeniedWorkspaceContext = {
  ok: false;
  error: NextResponse;
};

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

function deny(message: string, status: number, extraHeaders?: Record<string, string>): DeniedWorkspaceContext {
  return {
    ok: false,
    error: NextResponse.json({ error: message }, { status, headers: { ...NO_STORE_HEADERS, ...extraHeaders } }),
  };
}

export async function authorizeWorkspaceAccess(
  req: NextRequest,
  permission: WorkspacePermission,
  options: AuthorizeOptions = {},
): Promise<AuthorizedWorkspaceContext | DeniedWorkspaceContext> {
  try {
    const session = await getAuthenticatedSession(req);
    if (!session) {
      return deny("กรุณาเข้าสู่ระบบ", 401);
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      const origin = getAppOrigin();
      if (!origin) return deny("ระบบยังตั้งค่าไม่พร้อม", 503);
      if (req.headers.get("origin") !== origin.origin) {
        return deny("ไม่อนุญาตให้ส่งคำขอจากต้นทางนี้", 403);
      }
    }

    const expectedHeader = req.headers.get("x-timetable-workspace");
    if (options.workspaceId === undefined) {
      if (!session.active) {
        return deny("ไม่มีสิทธิ์เข้าถึงชุดงานนี้", 403);
      }
      const activeId = session.active.id;
      if (expectedHeader !== null && expectedHeader !== String(activeId)) {
        return deny("ชุดงานเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่", 409, { "x-timetable-workspace-mismatch": "1" });
      }
    } else {
      if (!Number.isSafeInteger(options.workspaceId) || options.workspaceId < 1) {
        return deny("รหัสชุดงานไม่ถูกต้อง", 400);
      }
      if (expectedHeader !== null && expectedHeader !== String(options.workspaceId)) {
        return deny("ชุดงานเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่", 409, { "x-timetable-workspace-mismatch": "1" });
      }
    }

    const targetWorkspaceId = options.workspaceId ?? session.active!.id;

    if (session.kind === "admin") {
      const workspace = await root.workspace.findUnique({
        where: { id: targetWorkspaceId },
        select: { id: true, legacyKey: true, adminOwnerId: true, archivedAt: true },
      });
      if (!workspace || (workspace.legacyKey !== "legacy" && workspace.adminOwnerId !== session.adminId)) {
        return deny("ไม่มีสิทธิ์เข้าถึงชุดงานนี้", 403);
      }
      if (workspace.archivedAt && !options.allowArchived) {
        return deny("ชุดงานนี้ถูกเก็บเข้าคลังแล้ว", 409);
      }
      return {
        ok: true,
        workspaceId: targetWorkspaceId,
        role: "LEGACY_ADMIN",
        actorKind: "admin",
        actorId: session.adminId,
        teacherId: null,
        prisma: workspacePrisma(targetWorkspaceId) as ReturnType<typeof workspacePrisma> & WorkspaceQueries,
      };
    }

    const [workspace, member, teacherAccount] = await Promise.all([
      root.workspace.findUnique({
        where: { id: targetWorkspaceId },
        select: { id: true, archivedAt: true },
      }),
      root.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId: targetWorkspaceId, userId: session.userId } },
        select: { role: true },
      }),
      root.teacherAccount.findUnique({
        where: { workspaceId_userId: { workspaceId: targetWorkspaceId, userId: session.userId } },
        select: { teacherId: true },
      }),
    ]);

    if (!workspace) {
      return deny("ไม่มีสิทธิ์เข้าถึงชุดงานนี้", 403);
    }
    if (workspace.archivedAt && !options.allowArchived) {
      return deny("ชุดงานนี้ถูกเก็บเข้าคลังแล้ว", 409);
    }

    const role: WorkspaceRole | null =
      member?.role === "OWNER" || member?.role === "EDITOR" || member?.role === "VIEWER"
        ? member.role
        : teacherAccount
          ? "TEACHER"
          : null;

    if (!role) {
      return deny("ไม่มีสิทธิ์เข้าถึงชุดงานนี้", 403);
    }

    if (!hasWorkspacePermission(role, permission)) {
      return deny("ไม่มีสิทธิ์ดำเนินการในบทบาทนี้", 403);
    }

    if (role === "TEACHER" && permission === "teacher:read_own") {
      if (!teacherAccount) {
        return deny("ไม่พบบัญชีครูที่ผูกไว้ในชุดงานนี้", 403);
      }
      if (options.teacherId !== undefined && options.teacherId !== null && options.teacherId !== teacherAccount.teacherId) {
        return deny("ดูได้เฉพาะตารางสอนของตนเองเท่านั้น", 403);
      }
    }

    return {
      ok: true,
      workspaceId: targetWorkspaceId,
      role,
      actorKind: "user",
      actorId: session.userId,
      teacherId: teacherAccount?.teacherId ?? null,
      prisma: workspacePrisma(targetWorkspaceId) as ReturnType<typeof workspacePrisma> & WorkspaceQueries,
    };
  } catch {
    return deny("ไม่สามารถตรวจสอบสิทธิ์ได้ในขณะนี้", 503);
  }
}
