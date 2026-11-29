import { NextRequest, NextResponse } from "next/server";
import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { computeDraftFingerprint, deriveVersionStatus, loadCurrentDraftEntries } from "@/lib/publication";
import { validateTimetable } from "@/app/api/validate/validation";

export const dynamic = "force-dynamic";

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:read_draft");
  if (!authz.ok) return authz.error;

  try {
    const [activePub, versions, auditEvents, currentEntries, validation] = await Promise.all([
      prisma.workspacePublication.findUnique({
        where: { workspaceId: authz.workspaceId },
        select: { versionId: true, updatedAt: true },
      }),
      prisma.scheduleVersion.findMany({
        where: { workspaceId: authz.workspaceId },
        orderBy: { versionNo: "desc" },
        select: {
          id: true,
          versionNo: true,
          createdAt: true,
          publishedAt: true,
          basedOnVersionId: true,
          restoredFromVersionId: true,
          contentHash: true,
          validationSummary: true,
          changeSummary: true,
          createdByUser: { select: { id: true, email: true, displayName: true } },
          createdByAdmin: { select: { id: true, username: true } },
          publishedByUser: { select: { id: true, email: true, displayName: true } },
          publishedByAdmin: { select: { id: true, username: true } },
          _count: { select: { entries: true } },
        },
      }),
      prisma.auditEvent.findMany({
        where: { workspaceId: authz.workspaceId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 50,
        select: {
          id: true,
          action: true,
          sourceVersionId: true,
          targetVersionId: true,
          details: true,
          createdAt: true,
          actorUser: { select: { id: true, email: true, displayName: true } },
          actorAdmin: { select: { id: true, username: true } },
        },
      }),
      prisma.$transaction(tx => loadCurrentDraftEntries(tx, authz.workspaceId)),
      validateTimetable(authz.prisma),
    ]);

    const activePublishedVersionId = activePub?.versionId ?? null;
    const currentDraftFingerprint = computeDraftFingerprint(currentEntries);

    return reply({
      workspaceId: authz.workspaceId,
      activePublishedVersionId,
      currentDraftFingerprint,
      currentEntryCount: currentEntries.length,
      validation,
      versions: versions.map(v => ({
        id: v.id,
        versionNo: v.versionNo,
        status: deriveVersionStatus(v, activePublishedVersionId),
        createdAt: v.createdAt,
        publishedAt: v.publishedAt,
        basedOnVersionId: v.basedOnVersionId,
        restoredFromVersionId: v.restoredFromVersionId,
        contentHash: v.contentHash,
        changeSummary: v.changeSummary,
        entryCount: v._count.entries,
        validationSummary: JSON.parse(v.validationSummary),
        createdBy: v.createdByUser
          ? { kind: "user", id: v.createdByUser.id, label: v.createdByUser.displayName || v.createdByUser.email }
          : v.createdByAdmin
            ? { kind: "admin", id: v.createdByAdmin.id, label: v.createdByAdmin.username }
            : null,
        publishedBy: v.publishedByUser
          ? { kind: "user", id: v.publishedByUser.id, label: v.publishedByUser.displayName || v.publishedByUser.email }
          : v.publishedByAdmin
            ? { kind: "admin", id: v.publishedByAdmin.id, label: v.publishedByAdmin.username }
            : null,
      })),
      auditEvents,
    });
  } catch {
    return reply({ error: "ไม่สามารถอ่านประวัติฉบับตารางได้ในขณะนี้" }, 503);
  }
}
