-- Phase 6: Timetable versions, immutable snapshot entries, active workspace publication pointer, and audit events.
-- Preserves existing Schedule, ScheduleGroup, Teacher, TeacherAccount, and session tables untouched.

CREATE TABLE "ScheduleVersion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workspaceId" INTEGER NOT NULL,
    "versionNo" INTEGER NOT NULL CHECK ("versionNo" >= 1),
    "createdByUserId" INTEGER,
    "createdByAdminId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedByUserId" INTEGER,
    "publishedByAdminId" INTEGER,
    "publishedAt" DATETIME,
    "basedOnVersionId" INTEGER,
    "restoredFromVersionId" INTEGER,
    "contentHash" TEXT NOT NULL CHECK (length("contentHash") = 64 AND "contentHash" NOT GLOB '*[^0-9a-f]*'),
    "validationSummary" TEXT NOT NULL,
    "changeSummary" TEXT,
    CONSTRAINT "ScheduleVersion_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ScheduleVersion_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "UserAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ScheduleVersion_createdByAdminId_fkey" FOREIGN KEY ("createdByAdminId") REFERENCES "Admin" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ScheduleVersion_publishedByUserId_fkey" FOREIGN KEY ("publishedByUserId") REFERENCES "UserAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ScheduleVersion_publishedByAdminId_fkey" FOREIGN KEY ("publishedByAdminId") REFERENCES "Admin" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ScheduleVersion_workspaceId_basedOnVersionId_fkey" FOREIGN KEY ("workspaceId", "basedOnVersionId") REFERENCES "ScheduleVersion" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ScheduleVersion_workspaceId_restoredFromVersionId_fkey" FOREIGN KEY ("workspaceId", "restoredFromVersionId") REFERENCES "ScheduleVersion" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ScheduleVersion_publish_actor_check" CHECK (
        ("publishedAt" IS NULL AND "publishedByUserId" IS NULL AND "publishedByAdminId" IS NULL)
        OR ("publishedAt" IS NOT NULL AND (
            ("publishedByUserId" IS NOT NULL AND "publishedByAdminId" IS NULL)
            OR ("publishedByUserId" IS NULL AND "publishedByAdminId" IS NOT NULL)
        ))
    )
);

CREATE UNIQUE INDEX "ScheduleVersion_workspaceId_id_key" ON "ScheduleVersion"("workspaceId", "id");
CREATE UNIQUE INDEX "ScheduleVersion_workspaceId_versionNo_key" ON "ScheduleVersion"("workspaceId", "versionNo");
CREATE INDEX "ScheduleVersion_workspaceId_publishedAt_idx" ON "ScheduleVersion"("workspaceId", "publishedAt");

CREATE TABLE "ScheduleVersionEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workspaceId" INTEGER NOT NULL,
    "versionId" INTEGER NOT NULL,
    "dayOfWeek" INTEGER NOT NULL CHECK ("dayOfWeek" BETWEEN 1 AND 7),
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "periodId" INTEGER,
    "periodNo" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "subjectId" INTEGER,
    "subjectCode" TEXT NOT NULL,
    "subjectName" TEXT NOT NULL,
    "roomId" INTEGER,
    "roomName" TEXT NOT NULL,
    "teacherId" INTEGER,
    "teacherCode" TEXT,
    "teacherName" TEXT,
    "primaryClassGroupId" INTEGER,
    "primaryClassGroupName" TEXT NOT NULL,
    CONSTRAINT "ScheduleVersionEntry_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ScheduleVersionEntry_workspaceId_versionId_fkey" FOREIGN KEY ("workspaceId", "versionId") REFERENCES "ScheduleVersion" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ScheduleVersionEntry_workspaceId_id_key" ON "ScheduleVersionEntry"("workspaceId", "id");
CREATE INDEX "ScheduleVersionEntry_workspaceId_versionId_idx" ON "ScheduleVersionEntry"("workspaceId", "versionId");
CREATE INDEX "ScheduleVersionEntry_workspaceId_versionId_teacherId_idx" ON "ScheduleVersionEntry"("workspaceId", "versionId", "teacherId");

CREATE TABLE "ScheduleVersionEntryGroup" (
    "workspaceId" INTEGER NOT NULL,
    "entryId" INTEGER NOT NULL,
    "groupOrder" INTEGER NOT NULL CHECK ("groupOrder" >= 0),
    "classGroupId" INTEGER,
    "classGroupName" TEXT NOT NULL,
    "classGroupYear" INTEGER NOT NULL,
    PRIMARY KEY ("entryId", "groupOrder"),
    CONSTRAINT "ScheduleVersionEntryGroup_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ScheduleVersionEntryGroup_workspaceId_entryId_fkey" FOREIGN KEY ("workspaceId", "entryId") REFERENCES "ScheduleVersionEntry" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ScheduleVersionEntryGroup_workspaceId_entryId_idx" ON "ScheduleVersionEntryGroup"("workspaceId", "entryId");
CREATE INDEX "ScheduleVersionEntryGroup_workspaceId_classGroupId_idx" ON "ScheduleVersionEntryGroup"("workspaceId", "classGroupId");

CREATE TABLE "WorkspacePublication" (
    "workspaceId" INTEGER NOT NULL PRIMARY KEY,
    "versionId" INTEGER NOT NULL,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkspacePublication_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkspacePublication_workspaceId_versionId_fkey" FOREIGN KEY ("workspaceId", "versionId") REFERENCES "ScheduleVersion" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WorkspacePublication_versionId_key" ON "WorkspacePublication"("versionId");
CREATE UNIQUE INDEX "WorkspacePublication_workspaceId_versionId_key" ON "WorkspacePublication"("workspaceId", "versionId");

CREATE TABLE "AuditEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workspaceId" INTEGER NOT NULL,
    "actorUserId" INTEGER,
    "actorAdminId" INTEGER,
    "action" TEXT NOT NULL CHECK ("action" IN ('VERSION_DRAFT_CREATED', 'VERSION_PUBLISHED', 'VERSION_RESTORED')),
    "sourceVersionId" INTEGER,
    "targetVersionId" INTEGER,
    "details" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AuditEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "UserAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AuditEvent_actorAdminId_fkey" FOREIGN KEY ("actorAdminId") REFERENCES "Admin" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AuditEvent_workspaceId_sourceVersionId_fkey" FOREIGN KEY ("workspaceId", "sourceVersionId") REFERENCES "ScheduleVersion" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AuditEvent_workspaceId_targetVersionId_fkey" FOREIGN KEY ("workspaceId", "targetVersionId") REFERENCES "ScheduleVersion" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "AuditEvent_workspaceId_createdAt_idx" ON "AuditEvent"("workspaceId", "createdAt");
