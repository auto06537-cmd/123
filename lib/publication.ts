import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { validateTimetable } from "@/app/api/validate/validation";
import type { WorkspaceQueries } from "./workspace-prisma";

export type PublicationActor = {
  kind: "admin" | "user";
  id: number;
};

export type VersionStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export class PublicationError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "PublicationError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function deriveVersionStatus(
  version: { id: number; publishedAt: Date | null },
  activePublishedVersionId: number | null,
): VersionStatus {
  if (!version.publishedAt) return "DRAFT";
  return version.id === activePublishedVersionId ? "PUBLISHED" : "ARCHIVED";
}

type TxClient = Prisma.TransactionClient;

function makeScopedValidationClient(tx: TxClient, workspaceId: number) {
  const scopeWhere = <T extends Record<string, unknown> | undefined>(where: T) => ({
    ...(where ?? {}),
    workspaceId,
  });
  return {
    schedule: {
      findMany: (args?: Parameters<TxClient["schedule"]["findMany"]>[0]) =>
        tx.schedule.findMany({ ...args, where: scopeWhere(args?.where as Record<string, unknown> | undefined) }),
    },
    subject: {
      findMany: (args?: Parameters<TxClient["subject"]["findMany"]>[0]) =>
        tx.subject.findMany({ ...args, where: scopeWhere(args?.where as Record<string, unknown> | undefined) }),
    },
    classGroup: {
      findMany: (args?: Parameters<TxClient["classGroup"]["findMany"]>[0]) =>
        tx.classGroup.findMany({ ...args, where: scopeWhere(args?.where as Record<string, unknown> | undefined) }),
    },
    period: {
      findMany: (args?: Parameters<TxClient["period"]["findMany"]>[0]) =>
        tx.period.findMany({ ...args, where: scopeWhere(args?.where as Record<string, unknown> | undefined) }),
    },
    lockedSlot: {
      findMany: (args?: Parameters<TxClient["lockedSlot"]["findMany"]>[0]) =>
        tx.lockedSlot.findMany({ ...args, where: scopeWhere(args?.where as Record<string, unknown> | undefined) }),
    },
  } as unknown as Pick<WorkspaceQueries, "schedule" | "subject" | "classGroup" | "period" | "lockedSlot">;
}

export type SnapshotEntryInput = {
  dayOfWeek: number;
  isLocked: boolean;
  periodId: number | null;
  periodNo: number;
  startTime: string;
  endTime: string;
  subjectId: number | null;
  subjectCode: string;
  subjectName: string;
  roomId: number | null;
  roomName: string;
  teacherId: number | null;
  teacherCode: string | null;
  teacherName: string | null;
  primaryClassGroupId: number | null;
  primaryClassGroupName: string;
  groups: Array<{
    classGroupId: number | null;
    classGroupName: string;
    classGroupYear: number;
  }>;
};

export async function loadCurrentDraftEntries(tx: TxClient, workspaceId: number): Promise<SnapshotEntryInput[]> {
  const schedules = await tx.schedule.findMany({
    where: { workspaceId },
    include: {
      classGroup: true,
      subject: true,
      room: true,
      period: true,
      teacher: true,
      groups: {
        include: { classGroup: true },
        orderBy: { classGroupId: "asc" },
      },
    },
    orderBy: [{ dayOfWeek: "asc" }, { period: { periodNo: "asc" } }, { id: "asc" }],
  });

  return schedules.map(s => {
    const groupMap = new Map<number, { classGroupId: number; classGroupName: string; classGroupYear: number }>();
    groupMap.set(s.classGroup.id, {
      classGroupId: s.classGroup.id,
      classGroupName: s.classGroup.name,
      classGroupYear: s.classGroup.year,
    });
    for (const link of s.groups) {
      groupMap.set(link.classGroup.id, {
        classGroupId: link.classGroup.id,
        classGroupName: link.classGroup.name,
        classGroupYear: link.classGroup.year,
      });
    }
    const groups = Array.from(groupMap.values()).sort(
      (a, b) => a.classGroupYear - b.classGroupYear || a.classGroupName.localeCompare(b.classGroupName) || a.classGroupId - b.classGroupId,
    );

    return {
      dayOfWeek: s.dayOfWeek,
      isLocked: s.isLocked,
      periodId: s.period.id,
      periodNo: s.period.periodNo,
      startTime: s.period.startTime,
      endTime: s.period.endTime,
      subjectId: s.subject.id,
      subjectCode: s.subject.code,
      subjectName: s.subject.name,
      roomId: s.room.id,
      roomName: s.room.name,
      teacherId: s.teacher?.id ?? null,
      teacherCode: s.teacher?.code ?? null,
      teacherName: s.teacher?.name ?? null,
      primaryClassGroupId: s.classGroup.id,
      primaryClassGroupName: s.classGroup.name,
      groups,
    };
  });
}

export function computeDraftFingerprint(entries: SnapshotEntryInput[]): string {
  const canonical = entries
    .map(e => ({
      d: e.dayOfWeek,
      l: e.isLocked,
      p: [e.periodId, e.periodNo, e.startTime, e.endTime],
      s: [e.subjectId, e.subjectCode, e.subjectName],
      r: [e.roomId, e.roomName],
      t: [e.teacherId, e.teacherCode, e.teacherName],
      g: e.groups.map(g => [g.classGroupId, g.classGroupName, g.classGroupYear]),
    }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

function validateSnapshotEntriesForPublish(entries: Array<{
  dayOfWeek: number;
  periodNo: number;
  roomId: number | null;
  roomName: string;
  teacherId: number | null;
  teacherName: string | null;
  groups: Array<{ classGroupId: number | null; classGroupName: string }>;
}>) {
  const issues: Array<{ type: "error"; message: string; detail?: string }> = [];
  if (entries.length === 0) {
    return { ready: false, blockers: ["EMPTY_TIMETABLE"], errors: 0, issues };
  }

  const roomSlots = new Map<string, number>();
  const teacherSlots = new Map<string, number>();
  const groupSlots = new Map<string, number>();

  for (const e of entries) {
    const roomKey = `${e.dayOfWeek}-${e.periodNo}-${e.roomId ?? e.roomName}`;
    roomSlots.set(roomKey, (roomSlots.get(roomKey) ?? 0) + 1);
    if (roomSlots.get(roomKey) === 2) {
      issues.push({
        type: "error",
        message: `ห้องเรียน "${e.roomName}" ถูกใช้ซ้ำ`,
        detail: `วันที่ ${e.dayOfWeek} คาบ ${e.periodNo}`,
      });
    }

    if (e.teacherId !== null) {
      const teacherKey = `${e.dayOfWeek}-${e.periodNo}-${e.teacherId}`;
      teacherSlots.set(teacherKey, (teacherSlots.get(teacherKey) ?? 0) + 1);
      if (teacherSlots.get(teacherKey) === 2) {
        issues.push({
          type: "error",
          message: `ครู "${e.teacherName ?? e.teacherId}" สอน 2 ห้องพร้อมกัน`,
          detail: `วันที่ ${e.dayOfWeek} คาบ ${e.periodNo}`,
        });
      }
    }

    for (const g of e.groups) {
      const gKey = `${e.dayOfWeek}-${e.periodNo}-${g.classGroupId ?? g.classGroupName}`;
      groupSlots.set(gKey, (groupSlots.get(gKey) ?? 0) + 1);
      if (groupSlots.get(gKey) === 2) {
        issues.push({
          type: "error",
          message: `กลุ่มเรียน "${g.classGroupName}" มีคาบเรียนซ้อนกัน`,
          detail: `วันที่ ${e.dayOfWeek} คาบ ${e.periodNo}`,
        });
      }
    }
  }

  const blockers = issues.length > 0 ? ["VALIDATION_ERRORS"] : [];
  return { ready: blockers.length === 0, blockers, errors: issues.length, issues };
}

function actorFields(actor: PublicationActor, prefix: "createdBy" | "publishedBy" | "actor") {
  if (actor.kind === "user") {
    return { [`${prefix}UserId`]: actor.id, [`${prefix}AdminId`]: null };
  }
  return { [`${prefix}UserId`]: null, [`${prefix}AdminId`]: actor.id };
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if ("code" in error && error.code === "P2002") return true;
  if ("message" in error && typeof error.message === "string" && error.message.includes("UNIQUE constraint failed")) {
    return true;
  }
  return false;
}

async function nextVersionNo(tx: TxClient, workspaceId: number): Promise<number> {
  const agg = await tx.scheduleVersion.aggregate({
    where: { workspaceId },
    _max: { versionNo: true },
  });
  return (agg._max.versionNo ?? 0) + 1;
}

export async function createDraftVersion(
  root: PrismaClient,
  workspaceId: number,
  actor: PublicationActor,
  options: { changeSummary?: string | null } = {},
) {
  const changeSummary = options.changeSummary?.trim() ? options.changeSummary.trim().slice(0, 200) : null;

  return root.$transaction(async tx => {
    const entries = await loadCurrentDraftEntries(tx, workspaceId);
    const contentHash = computeDraftFingerprint(entries);
    const validation = await validateTimetable(makeScopedValidationClient(tx, workspaceId));
    if (!validation || !("publicationReadiness" in validation)) {
      throw new PublicationError(500, "VALIDATION_UNAVAILABLE", "ไม่สามารถตรวจตารางได้ในขณะนี้");
    }

    const activePub = await tx.workspacePublication.findUnique({
      where: { workspaceId },
      select: { versionId: true },
    });
    const versionNo = await nextVersionNo(tx, workspaceId);

    const validationSummary = {
      valid: validation.valid,
      complete: validation.complete,
      errors: validation.errors,
      warnings: validation.warnings,
      missingPeriods: validation.missingPeriods,
      ready: validation.publicationReadiness.ready,
      blockers: validation.publicationReadiness.blockers,
    };

    const created = await tx.scheduleVersion.create({
      data: {
        workspaceId,
        versionNo,
        ...actorFields(actor, "createdBy"),
        basedOnVersionId: activePub?.versionId ?? null,
        contentHash,
        validationSummary: JSON.stringify(validationSummary),
        changeSummary,
      },
      select: {
        id: true,
        workspaceId: true,
        versionNo: true,
        createdAt: true,
        publishedAt: true,
        basedOnVersionId: true,
        restoredFromVersionId: true,
        contentHash: true,
        changeSummary: true,
      },
    });

    for (const entry of entries) {
      const savedEntry = await tx.scheduleVersionEntry.create({
        data: {
          workspaceId,
          versionId: created.id,
          dayOfWeek: entry.dayOfWeek,
          isLocked: entry.isLocked,
          periodId: entry.periodId,
          periodNo: entry.periodNo,
          startTime: entry.startTime,
          endTime: entry.endTime,
          subjectId: entry.subjectId,
          subjectCode: entry.subjectCode,
          subjectName: entry.subjectName,
          roomId: entry.roomId,
          roomName: entry.roomName,
          teacherId: entry.teacherId,
          teacherCode: entry.teacherCode,
          teacherName: entry.teacherName,
          primaryClassGroupId: entry.primaryClassGroupId,
          primaryClassGroupName: entry.primaryClassGroupName,
        },
        select: { id: true },
      });

      if (entry.groups.length > 0) {
        await tx.scheduleVersionEntryGroup.createMany({
          data: entry.groups.map((g, idx) => ({
            workspaceId,
            entryId: savedEntry.id,
            groupOrder: idx,
            classGroupId: g.classGroupId,
            classGroupName: g.classGroupName,
            classGroupYear: g.classGroupYear,
          })),
        });
      }
    }

    await tx.auditEvent.create({
      data: {
        workspaceId,
        ...actorFields(actor, "actor"),
        action: "VERSION_DRAFT_CREATED",
        sourceVersionId: activePub?.versionId ?? null,
        targetVersionId: created.id,
        details: JSON.stringify({
          versionNo: created.versionNo,
          entryCount: entries.length,
          ready: validationSummary.ready,
          blockers: validationSummary.blockers,
        }),
      },
    });

    return {
      version: {
        ...created,
        status: "DRAFT" as VersionStatus,
        entryCount: entries.length,
        validationSummary,
      },
      validation,
    };
  }, { timeout: 30000 });
}

export async function publishDraftVersion(
  root: PrismaClient,
  workspaceId: number,
  actor: PublicationActor,
  params: {
    versionId: number;
    expectedPublishedVersionId: number | null;
    expectedContentHash?: string;
  },
) {
  try {
    return await root.$transaction(async tx => {
      const currentPub = await tx.workspacePublication.findUnique({
        where: { workspaceId },
        select: { versionId: true },
      });
      const currentPublishedId = currentPub?.versionId ?? null;
      if (currentPublishedId !== params.expectedPublishedVersionId) {
        throw new PublicationError(
          409,
          "STALE_PUBLICATION",
          "ฉบับที่เผยแพร่อยู่เปลี่ยนไปแล้ว กรุณาโหลดข้อมูลใหม่ก่อนเผยแพร่",
          { currentPublishedVersionId: currentPublishedId },
        );
      }

      const draft = await tx.scheduleVersion.findUnique({
        where: { workspaceId_id: { workspaceId, id: params.versionId } },
        include: {
          entries: {
            include: { groups: { orderBy: { groupOrder: "asc" } } },
            orderBy: [{ dayOfWeek: "asc" }, { periodNo: "asc" }, { id: "asc" }],
          },
        },
      });
      if (!draft) {
        throw new PublicationError(404, "VERSION_NOT_FOUND", "ไม่พบฉบับร่างที่ต้องการเผยแพร่ในชุดงานนี้");
      }
      if (draft.publishedAt) {
        throw new PublicationError(409, "ALREADY_PUBLISHED", "ฉบับนี้ถูกเผยแพร่ไปแล้ว");
      }
      if (params.expectedContentHash && params.expectedContentHash !== draft.contentHash) {
        throw new PublicationError(
          409,
          "STALE_DRAFT",
          "ข้อมูลฉบับร่างไม่ตรงกับที่แสดงบนหน้าจอ กรุณาโหลดข้อมูลใหม่",
        );
      }

      // Re-validate the exact data being published inside the same transaction.
      if (draft.restoredFromVersionId === null) {
        const liveEntries = await loadCurrentDraftEntries(tx, workspaceId);
        const liveHash = computeDraftFingerprint(liveEntries);
        if (liveHash !== draft.contentHash) {
          throw new PublicationError(
            409,
            "STALE_DRAFT",
            "ตารางที่กำลังแก้มีการเปลี่ยนแปลงหลังบันทึกฉบับร่างนี้ กรุณาสร้างร่างใหม่และตรวจความพร้อมอีกครั้ง",
          );
        }
        const validation = await validateTimetable(makeScopedValidationClient(tx, workspaceId));
        if (!validation || !("publicationReadiness" in validation) || !validation.publicationReadiness.ready) {
          throw new PublicationError(
            422,
            "VALIDATION_FAILED",
            "ตารางยังไม่พร้อมเผยแพร่ กรุณาแก้ไขข้อผิดพลาดและคาบที่ขาดก่อนเผยแพร่",
            validation && "publicationReadiness" in validation
              ? {
                  blockers: validation.publicationReadiness.blockers,
                  errors: validation.errors,
                  missingPeriods: validation.missingPeriods,
                  issues: validation.issues,
                }
              : undefined,
          );
        }
      } else {
        const snapCheck = validateSnapshotEntriesForPublish(draft.entries);
        if (!snapCheck.ready) {
          throw new PublicationError(
            422,
            "VALIDATION_FAILED",
            "ฉบับร่างที่ย้อนกลับยังมีข้อผิดพลาดและยังไม่พร้อมเผยแพร่",
            { blockers: snapCheck.blockers, errors: snapCheck.errors, issues: snapCheck.issues },
          );
        }
      }

      const now = new Date();
      const claimedVersion = await tx.scheduleVersion.updateMany({
        where: { id: draft.id, workspaceId, publishedAt: null },
        data: {
          publishedAt: now,
          ...actorFields(actor, "publishedBy"),
        },
      });
      if (claimedVersion.count !== 1) {
        throw new PublicationError(409, "CONCURRENT_PUBLISH", "มีคำขอเผยแพร่อื่นดำเนินการไปแล้ว กรุณาโหลดข้อมูลใหม่");
      }

      if (params.expectedPublishedVersionId === null) {
        await tx.workspacePublication.create({
          data: { workspaceId, versionId: draft.id, updatedAt: now },
        });
      } else {
        const moved = await tx.workspacePublication.updateMany({
          where: { workspaceId, versionId: params.expectedPublishedVersionId },
          data: { versionId: draft.id, updatedAt: now },
        });
        if (moved.count !== 1) {
          throw new PublicationError(409, "CONCURRENT_PUBLISH", "มีคำขอเผยแพร่อื่นเปลี่ยนฉบับใช้งานไปแล้ว กรุณาโหลดข้อมูลใหม่");
        }
      }

      await tx.auditEvent.create({
        data: {
          workspaceId,
          ...actorFields(actor, "actor"),
          action: "VERSION_PUBLISHED",
          sourceVersionId: params.expectedPublishedVersionId,
          targetVersionId: draft.id,
          details: JSON.stringify({
            versionNo: draft.versionNo,
            previousVersionId: params.expectedPublishedVersionId,
            restoredFromVersionId: draft.restoredFromVersionId,
            entryCount: draft.entries.length,
          }),
        },
      });

      return {
        publishedVersionId: draft.id,
        versionNo: draft.versionNo,
        previousVersionId: params.expectedPublishedVersionId,
        publishedAt: now,
      };
    }, { timeout: 30000 });
  } catch (error) {
    if (error instanceof PublicationError) throw error;
    if (isUniqueConstraintError(error)) {
      throw new PublicationError(409, "CONCURRENT_PUBLISH", "มีคำขอเผยแพร่อื่นสำเร็จไปแล้ว กรุณาโหลดข้อมูลใหม่");
    }
    throw error;
  }
}

export async function rollbackToVersionAsDraft(
  root: PrismaClient,
  workspaceId: number,
  actor: PublicationActor,
  params: { sourceVersionId: number; changeSummary?: string | null },
) {
  const changeSummary = params.changeSummary?.trim() ? params.changeSummary.trim().slice(0, 200) : null;

  return root.$transaction(async tx => {
    const source = await tx.scheduleVersion.findUnique({
      where: { workspaceId_id: { workspaceId, id: params.sourceVersionId } },
      include: {
        entries: {
          include: { groups: { orderBy: { groupOrder: "asc" } } },
          orderBy: [{ dayOfWeek: "asc" }, { periodNo: "asc" }, { id: "asc" }],
        },
      },
    });
    if (!source) {
      throw new PublicationError(404, "VERSION_NOT_FOUND", "ไม่พบฉบับประวัติที่ต้องการย้อนกลับในชุดงานนี้");
    }
    if (!source.publishedAt) {
      throw new PublicationError(400, "SOURCE_NOT_PUBLISHED", "สามารถสร้างร่างย้อนกลับได้เฉพาะฉบับที่เคยเผยแพร่แล้ว");
    }

    const activePub = await tx.workspacePublication.findUnique({
      where: { workspaceId },
      select: { versionId: true },
    });
    const versionNo = await nextVersionNo(tx, workspaceId);

    // Check whether master data referenced in the historical snapshot has changed or been deleted.
    const [teachers, rooms, subjects, periods, groups] = await Promise.all([
      tx.teacher.findMany({ where: { workspaceId }, select: { id: true, name: true } }),
      tx.room.findMany({ where: { workspaceId }, select: { id: true, name: true } }),
      tx.subject.findMany({ where: { workspaceId }, select: { id: true, name: true } }),
      tx.period.findMany({ where: { workspaceId }, select: { id: true, periodNo: true, startTime: true, endTime: true } }),
      tx.classGroup.findMany({ where: { workspaceId }, select: { id: true, name: true } }),
    ]);
    const teacherMap = new Map(teachers.map(t => [t.id, t]));
    const roomMap = new Map(rooms.map(r => [r.id, r]));
    const subjectMap = new Map(subjects.map(s => [s.id, s]));
    const periodMap = new Map(periods.map(p => [p.id, p]));
    const groupMap = new Map(groups.map(g => [g.id, g]));

    const warningsSet = new Set<string>();
    for (const e of source.entries) {
      if (e.teacherId !== null && !teacherMap.has(e.teacherId)) {
        warningsSet.add(`ไม่พบครูเดิม "${e.teacherName ?? e.teacherId}" ในข้อมูลปัจจุบัน`);
      }
      if (e.roomId !== null && !roomMap.has(e.roomId)) {
        warningsSet.add(`ไม่พบห้องเรียนเดิม "${e.roomName}" ในข้อมูลปัจจุบัน`);
      }
      if (e.subjectId !== null && !subjectMap.has(e.subjectId)) {
        warningsSet.add(`ไม่พบรายวิชาเดิม "${e.subjectName}" ในข้อมูลปัจจุบัน`);
      }
      if (e.periodId !== null && !periodMap.has(e.periodId)) {
        warningsSet.add(`ไม่พบคาบเรียนเดิมที่ ${e.periodNo} (${e.startTime}-${e.endTime}) ในข้อมูลปัจจุบัน`);
      }
      for (const g of e.groups) {
        if (g.classGroupId !== null && !groupMap.has(g.classGroupId)) {
          warningsSet.add(`ไม่พบกลุ่มเรียนเดิม "${g.classGroupName}" ในข้อมูลปัจจุบัน`);
        }
      }
    }

    const snapValidation = validateSnapshotEntriesForPublish(source.entries);
    const created = await tx.scheduleVersion.create({
      data: {
        workspaceId,
        versionNo,
        ...actorFields(actor, "createdBy"),
        basedOnVersionId: activePub?.versionId ?? null,
        restoredFromVersionId: source.id,
        contentHash: source.contentHash,
        validationSummary: JSON.stringify({
          valid: snapValidation.errors === 0,
          complete: snapValidation.ready,
          errors: snapValidation.errors,
          warnings: warningsSet.size,
          missingPeriods: 0,
          ready: snapValidation.ready,
          blockers: snapValidation.blockers,
        }),
        changeSummary: changeSummary ?? `ย้อนกลับจากฉบับที่ ${source.versionNo}`,
      },
      select: {
        id: true,
        workspaceId: true,
        versionNo: true,
        createdAt: true,
        publishedAt: true,
        basedOnVersionId: true,
        restoredFromVersionId: true,
        contentHash: true,
        changeSummary: true,
      },
    });

    for (const entry of source.entries) {
      const savedEntry = await tx.scheduleVersionEntry.create({
        data: {
          workspaceId,
          versionId: created.id,
          dayOfWeek: entry.dayOfWeek,
          isLocked: entry.isLocked,
          periodId: entry.periodId,
          periodNo: entry.periodNo,
          startTime: entry.startTime,
          endTime: entry.endTime,
          subjectId: entry.subjectId,
          subjectCode: entry.subjectCode,
          subjectName: entry.subjectName,
          roomId: entry.roomId,
          roomName: entry.roomName,
          teacherId: entry.teacherId,
          teacherCode: entry.teacherCode,
          teacherName: entry.teacherName,
          primaryClassGroupId: entry.primaryClassGroupId,
          primaryClassGroupName: entry.primaryClassGroupName,
        },
        select: { id: true },
      });

      if (entry.groups.length > 0) {
        await tx.scheduleVersionEntryGroup.createMany({
          data: entry.groups.map((g, idx) => ({
            workspaceId,
            entryId: savedEntry.id,
            groupOrder: idx,
            classGroupId: g.classGroupId,
            classGroupName: g.classGroupName,
            classGroupYear: g.classGroupYear,
          })),
        });
      }
    }

    await tx.auditEvent.create({
      data: {
        workspaceId,
        ...actorFields(actor, "actor"),
        action: "VERSION_RESTORED",
        sourceVersionId: source.id,
        targetVersionId: created.id,
        details: JSON.stringify({
          sourceVersionNo: source.versionNo,
          newVersionNo: created.versionNo,
          reconciliationWarnings: Array.from(warningsSet),
        }),
      },
    });

    return {
      version: {
        ...created,
        status: "DRAFT" as VersionStatus,
        entryCount: source.entries.length,
      },
      activePublishedVersionId: activePub?.versionId ?? null,
      reconciliationWarnings: Array.from(warningsSet),
    };
  }, { timeout: 30000 });
}

export async function getPublishedTimetable(
  root: PrismaClient,
  workspaceId: number,
  options: { classGroupId?: number } = {},
) {
  const pub = await root.workspacePublication.findUnique({
    where: { workspaceId },
    include: {
      version: {
        select: {
          id: true,
          versionNo: true,
          publishedAt: true,
          restoredFromVersionId: true,
          changeSummary: true,
        },
      },
    },
  });

  if (!pub) {
    return { published: false as const, version: null, entries: [] };
  }

  const entries = await root.scheduleVersionEntry.findMany({
    where: {
      workspaceId,
      versionId: pub.versionId,
      ...(options.classGroupId !== undefined
        ? { groups: { some: { workspaceId, classGroupId: options.classGroupId } } }
        : {}),
    },
    include: { groups: { orderBy: { groupOrder: "asc" } } },
    orderBy: [{ dayOfWeek: "asc" }, { periodNo: "asc" }, { id: "asc" }],
  });

  return {
    published: true as const,
    version: { ...pub.version, status: "PUBLISHED" as const },
    entries,
  };
}

export async function getTeacherPublishedTimetable(
  root: PrismaClient,
  workspaceId: number,
  teacherId: number,
) {
  const pub = await root.workspacePublication.findUnique({
    where: { workspaceId },
    include: {
      version: {
        select: {
          id: true,
          versionNo: true,
          publishedAt: true,
          changeSummary: true,
        },
      },
    },
  });

  const emptySummary = [1, 2, 3, 4, 5].map(day => ({ day, count: 0 }));
  if (!pub) {
    return {
      published: false as const,
      version: null,
      teacherId,
      schedules: [],
      summary: emptySummary,
      total: 0,
    };
  }

  const schedules = await root.scheduleVersionEntry.findMany({
    where: { workspaceId, versionId: pub.versionId, teacherId },
    include: { groups: { orderBy: { groupOrder: "asc" } } },
    orderBy: [{ dayOfWeek: "asc" }, { periodNo: "asc" }, { id: "asc" }],
  });

  const summary = [1, 2, 3, 4, 5].map(day => ({
    day,
    count: schedules.filter(s => s.dayOfWeek === day).length,
  }));

  return {
    published: true as const,
    version: { ...pub.version, status: "PUBLISHED" as const },
    teacherId,
    schedules,
    summary,
    total: schedules.length,
  };
}
