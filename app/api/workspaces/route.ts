import { NextRequest, NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getWorkspaceSession } from "@/lib/workspace-session";
import { cloneWorkspaceData } from "@/lib/workspace-clone";
import { readJsonBody, RequestBodyError } from "@/lib/request-json";
import { isObject, positiveInt } from "../schedules/data";

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  const denied = await denyUnlessAdmin(req);
  if (denied) return denied;
  try {
    const session = await getWorkspaceSession(req);
    if (!session) return reply({ error: "กรุณาเข้าสู่ระบบ" }, 401);
    const workspaces = await prisma.workspace.findMany({
      where: { OR: [{ legacyKey: "legacy" }, { adminOwnerId: session.adminId }] },
      orderBy: [{ archivedAt: "asc" }, { id: "asc" }],
      select: { id: true, name: true, archivedAt: true, legacyKey: true },
    });
    return reply({ workspaces, activeId: session.active.id });
  } catch {
    return reply({ error: "อ่านชุดงานไม่ได้" }, 503);
  }
}

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin(req);
  if (denied) return denied;
  try {
    const session = await getWorkspaceSession(req);
    if (!session) return reply({ error: "กรุณาเข้าสู่ระบบ" }, 401);
    const body = await readJsonBody(req, 4096);
    if (!isObject(body) || typeof body.action !== "string") return reply({ error: "คำขอไม่ถูกต้อง" }, 400);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const action = body.action;
    if (!["create", "rename", "select", "archive", "restore", "clone", "deleteEmpty"].includes(action)) {
      return reply({ error: "คำสั่งไม่ถูกต้อง" }, 400);
    }
    if (["create", "rename", "clone"].includes(action) && (!name || name.length > 100)) {
      return reply({ error: "ระบุชื่อชุดงานไม่เกิน 100 ตัวอักษร" }, 400);
    }
    const id = positiveInt(body.id);
    if (action !== "create" && !id) return reply({ error: "รหัสชุดงานไม่ถูกต้อง" }, 400);

    return await prisma.$transaction(async tx => {
      const account = await tx.adminSession.findUnique({
        where: { tokenHash: session.tokenHash },
        select: { adminId: true, expiresAt: true },
      });
      if (!account || account.expiresAt.getTime() <= Date.now()) return reply({ error: "กรุณาเข้าสู่ระบบ" }, 401);
      if (action === "create") {
        const created = await tx.workspace.create({ data: { name, adminOwnerId: account.adminId } });
        return reply({ id: created.id }, 201);
      }
      const workspace = await tx.workspace.findFirst({
        where: { id, OR: [{ legacyKey: "legacy" }, { adminOwnerId: account.adminId }] },
      });
      if (!workspace) return reply({ error: "ไม่พบชุดงาน" }, 404);
      if (action === "select") {
        if (workspace.archivedAt) return reply({ error: "เปิดชุดงานนี้ไม่ได้จนกว่าจะกู้คืน" }, 409);
        await tx.adminSession.update({ where: { tokenHash: session.tokenHash }, data: { activeWorkspaceId: workspace.id } });
        return reply({ ok: true });
      }
      if (action === "clone") {
        const copy = await tx.workspace.create({ data: { name, adminOwnerId: account.adminId } });
        await cloneWorkspaceData(tx, workspace.id, copy.id);
        return reply({ id: copy.id }, 201);
      }
      if (workspace.legacyKey) return reply({ error: "ชุดงานเดิมใช้เป็นค่าเริ่มต้นของระบบ" }, 409);
      if (action === "deleteEmpty") {
        if (!workspace.archivedAt || name !== workspace.name) return reply({ error: "เก็บชุดงานเข้าคลังและพิมพ์ชื่อให้ตรงก่อนลบ" }, 409);
        const scope = { where: { workspaceId: workspace.id } };
        const counts = await Promise.all([
          tx.subject.count(scope), tx.room.count(scope), tx.classGroup.count(scope), tx.period.count(scope), tx.teacher.count(scope),
          tx.workspaceMember.count(scope), tx.workspaceInvitation.count(scope),
        ]);
        if (counts.some(count => count > 0)) return reply({ error: "ชุดงานนี้มีข้อมูลและยังลบถาวรไม่ได้ สามารถเก็บเข้าคลังได้" }, 409);
        await tx.workspace.delete({ where: { id: workspace.id } });
      } else if (action === "rename") {
        await tx.workspace.update({ where: { id: workspace.id }, data: { name } });
      } else if (action === "archive") {
        await tx.workspace.update({ where: { id: workspace.id }, data: { archivedAt: new Date() } });
        await tx.adminSession.updateMany({ where: { activeWorkspaceId: workspace.id }, data: { activeWorkspaceId: null } });
      } else if (action === "restore") {
        await tx.workspace.update({ where: { id: workspace.id }, data: { archivedAt: null } });
      }
      return reply({ ok: true });
    }, { timeout: 30000 });
  } catch (error) {
    if (error instanceof RequestBodyError) return reply({ error: error.message }, error.status);
    return reply({ error: "ดำเนินการกับชุดงานไม่ได้" }, 500);
  }
}
