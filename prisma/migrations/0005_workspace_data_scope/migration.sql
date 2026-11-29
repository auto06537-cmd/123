-- RedefineTables
PRAGMA foreign_keys=OFF;
BEGIN IMMEDIATE;

-- Existing data belongs to the singleton legacy workspace from migration 0003.
CREATE TEMP TABLE "_workspace_scope_guard" ("ok" INTEGER NOT NULL CHECK ("ok" = 1));
INSERT INTO "_workspace_scope_guard" VALUES ((SELECT "id" FROM "Workspace" WHERE "legacyKey" = 'legacy'));

DROP TRIGGER "Schedule_insert_primary_group";
DROP TRIGGER "Schedule_update_primary_group";
CREATE TABLE "new_Subject" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "periodsPerWeek" INTEGER NOT NULL,
    "isCommon" BOOLEAN NOT NULL DEFAULT false,
    "pairedMode" TEXT CHECK ("pairedMode" IN ('SHARED_ROOM', 'SEPARATE_ROOMS')),
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Subject_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Subject" ("code", "createdAt", "id", "isCommon", "name", "pairedMode", "periodsPerWeek") SELECT "code", "createdAt", "id", "isCommon", "name", "pairedMode", "periodsPerWeek" FROM "Subject";
DROP TABLE "Subject";
ALTER TABLE "new_Subject" RENAME TO "Subject";
CREATE UNIQUE INDEX "Subject_workspaceId_id_key" ON "Subject"("workspaceId", "id");
CREATE UNIQUE INDEX "Subject_workspaceId_code_key" ON "Subject"("workspaceId", "code");
CREATE TABLE "new_Room" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 40,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Room_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Room" ("capacity", "createdAt", "id", "name") SELECT "capacity", "createdAt", "id", "name" FROM "Room";
DROP TABLE "Room";
ALTER TABLE "new_Room" RENAME TO "Room";
CREATE UNIQUE INDEX "Room_workspaceId_id_key" ON "Room"("workspaceId", "id");
CREATE UNIQUE INDEX "Room_workspaceId_name_key" ON "Room"("workspaceId", "name");
CREATE TABLE "new_ClassGroup" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "year" INTEGER NOT NULL DEFAULT 1,
    "pairKey" TEXT,
    "maxEndPeriod" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClassGroup_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ClassGroup" ("createdAt", "id", "maxEndPeriod", "name", "pairKey", "year") SELECT "createdAt", "id", "maxEndPeriod", "name", "pairKey", "year" FROM "ClassGroup";
DROP TABLE "ClassGroup";
ALTER TABLE "new_ClassGroup" RENAME TO "ClassGroup";
CREATE UNIQUE INDEX "ClassGroup_workspaceId_id_key" ON "ClassGroup"("workspaceId", "id");
CREATE UNIQUE INDEX "ClassGroup_workspaceId_name_key" ON "ClassGroup"("workspaceId", "name");
CREATE TABLE "new_Period" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "periodNo" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "isLunch" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Period_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Period" ("endTime", "id", "isLunch", "periodNo", "startTime") SELECT "endTime", "id", "isLunch", "periodNo", "startTime" FROM "Period";
DROP TABLE "Period";
ALTER TABLE "new_Period" RENAME TO "Period";
CREATE UNIQUE INDEX "Period_workspaceId_id_key" ON "Period"("workspaceId", "id");
CREATE UNIQUE INDEX "Period_workspaceId_periodNo_key" ON "Period"("workspaceId", "periodNo");
CREATE TABLE "new_Teacher" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "maxPeriodsPerDay" INTEGER NOT NULL DEFAULT 4,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Teacher_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Teacher" ("code", "createdAt", "id", "maxPeriodsPerDay", "name") SELECT "code", "createdAt", "id", "maxPeriodsPerDay", "name" FROM "Teacher";
DROP TABLE "Teacher";
ALTER TABLE "new_Teacher" RENAME TO "Teacher";
CREATE UNIQUE INDEX "Teacher_workspaceId_id_key" ON "Teacher"("workspaceId", "id");
CREATE UNIQUE INDEX "Teacher_workspaceId_code_key" ON "Teacher"("workspaceId", "code");
CREATE TABLE "new_TeacherSubject" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "teacherId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    CONSTRAINT "TeacherSubject_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TeacherSubject_workspaceId_teacherId_fkey" FOREIGN KEY ("workspaceId", "teacherId") REFERENCES "Teacher" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TeacherSubject_workspaceId_subjectId_fkey" FOREIGN KEY ("workspaceId", "subjectId") REFERENCES "Subject" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_TeacherSubject" ("id", "subjectId", "teacherId") SELECT "id", "subjectId", "teacherId" FROM "TeacherSubject";
DROP TABLE "TeacherSubject";
ALTER TABLE "new_TeacherSubject" RENAME TO "TeacherSubject";
CREATE INDEX "TeacherSubject_workspaceId_idx" ON "TeacherSubject"("workspaceId");
CREATE UNIQUE INDEX "TeacherSubject_teacherId_subjectId_key" ON "TeacherSubject"("teacherId", "subjectId");
CREATE TABLE "new_TeacherBusy" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "teacherId" INTEGER NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "periodId" INTEGER NOT NULL,
    "reason" TEXT,
    CONSTRAINT "TeacherBusy_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TeacherBusy_workspaceId_teacherId_fkey" FOREIGN KEY ("workspaceId", "teacherId") REFERENCES "Teacher" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TeacherBusy_workspaceId_periodId_fkey" FOREIGN KEY ("workspaceId", "periodId") REFERENCES "Period" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_TeacherBusy" ("dayOfWeek", "id", "periodId", "reason", "teacherId") SELECT "dayOfWeek", "id", "periodId", "reason", "teacherId" FROM "TeacherBusy";
DROP TABLE "TeacherBusy";
ALTER TABLE "new_TeacherBusy" RENAME TO "TeacherBusy";
CREATE INDEX "TeacherBusy_workspaceId_idx" ON "TeacherBusy"("workspaceId");
CREATE UNIQUE INDEX "TeacherBusy_teacherId_dayOfWeek_periodId_key" ON "TeacherBusy"("teacherId", "dayOfWeek", "periodId");
CREATE TABLE "new_Schedule" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dayOfWeek" INTEGER NOT NULL,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "classGroupId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "roomId" INTEGER NOT NULL,
    "periodId" INTEGER NOT NULL,
    "teacherId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Schedule_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Schedule_workspaceId_classGroupId_fkey" FOREIGN KEY ("workspaceId", "classGroupId") REFERENCES "ClassGroup" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Schedule_workspaceId_subjectId_fkey" FOREIGN KEY ("workspaceId", "subjectId") REFERENCES "Subject" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Schedule_workspaceId_roomId_fkey" FOREIGN KEY ("workspaceId", "roomId") REFERENCES "Room" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Schedule_workspaceId_periodId_fkey" FOREIGN KEY ("workspaceId", "periodId") REFERENCES "Period" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Schedule_workspaceId_teacherId_fkey" FOREIGN KEY ("workspaceId", "teacherId") REFERENCES "Teacher" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Schedule" ("classGroupId", "createdAt", "dayOfWeek", "id", "isLocked", "periodId", "roomId", "subjectId", "teacherId") SELECT "classGroupId", "createdAt", "dayOfWeek", "id", "isLocked", "periodId", "roomId", "subjectId", "teacherId" FROM "Schedule";
DROP TABLE "Schedule";
ALTER TABLE "new_Schedule" RENAME TO "Schedule";
CREATE INDEX "Schedule_workspaceId_idx" ON "Schedule"("workspaceId");
CREATE UNIQUE INDEX "Schedule_workspaceId_id_dayOfWeek_periodId_key" ON "Schedule"("workspaceId", "id", "dayOfWeek", "periodId");
CREATE UNIQUE INDEX "Schedule_dayOfWeek_roomId_periodId_key" ON "Schedule"("dayOfWeek", "roomId", "periodId");
CREATE UNIQUE INDEX "Schedule_dayOfWeek_classGroupId_periodId_key" ON "Schedule"("dayOfWeek", "classGroupId", "periodId");
CREATE TABLE "new_ScheduleGroup" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "scheduleId" INTEGER NOT NULL,
    "classGroupId" INTEGER NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "periodId" INTEGER NOT NULL,

    PRIMARY KEY ("scheduleId", "classGroupId"),
    CONSTRAINT "ScheduleGroup_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ScheduleGroup_workspaceId_scheduleId_dayOfWeek_periodId_fkey" FOREIGN KEY ("workspaceId", "scheduleId", "dayOfWeek", "periodId") REFERENCES "Schedule" ("workspaceId", "id", "dayOfWeek", "periodId") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ScheduleGroup_workspaceId_classGroupId_fkey" FOREIGN KEY ("workspaceId", "classGroupId") REFERENCES "ClassGroup" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ScheduleGroup" ("classGroupId", "dayOfWeek", "periodId", "scheduleId") SELECT "classGroupId", "dayOfWeek", "periodId", "scheduleId" FROM "ScheduleGroup";
DROP TABLE "ScheduleGroup";
ALTER TABLE "new_ScheduleGroup" RENAME TO "ScheduleGroup";
CREATE INDEX "ScheduleGroup_workspaceId_idx" ON "ScheduleGroup"("workspaceId");
CREATE UNIQUE INDEX "ScheduleGroup_dayOfWeek_classGroupId_periodId_key" ON "ScheduleGroup"("dayOfWeek", "classGroupId", "periodId");
CREATE TABLE "new_LockedSlot" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dayOfWeek" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "classGroupId" INTEGER NOT NULL,
    "subjectId" INTEGER,
    "periodId" INTEGER NOT NULL,
    CONSTRAINT "LockedSlot_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LockedSlot_workspaceId_classGroupId_fkey" FOREIGN KEY ("workspaceId", "classGroupId") REFERENCES "ClassGroup" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LockedSlot_workspaceId_subjectId_fkey" FOREIGN KEY ("workspaceId", "subjectId") REFERENCES "Subject" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LockedSlot_workspaceId_periodId_fkey" FOREIGN KEY ("workspaceId", "periodId") REFERENCES "Period" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_LockedSlot" ("classGroupId", "dayOfWeek", "id", "label", "periodId", "subjectId") SELECT "classGroupId", "dayOfWeek", "id", "label", "periodId", "subjectId" FROM "LockedSlot";
DROP TABLE "LockedSlot";
ALTER TABLE "new_LockedSlot" RENAME TO "LockedSlot";
CREATE INDEX "LockedSlot_workspaceId_idx" ON "LockedSlot"("workspaceId");
CREATE UNIQUE INDEX "LockedSlot_dayOfWeek_classGroupId_periodId_key" ON "LockedSlot"("dayOfWeek", "classGroupId", "periodId");
CREATE TABLE "new_ClassGroupSubject" (
    "workspaceId" INTEGER NOT NULL DEFAULT 1,
    "classGroupId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "periodsPerWeek" INTEGER NOT NULL CHECK (typeof("periodsPerWeek") = 'integer' AND "periodsPerWeek" BETWEEN 1 AND 2147483647),

    PRIMARY KEY ("classGroupId", "subjectId"),
    CONSTRAINT "ClassGroupSubject_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ClassGroupSubject_workspaceId_classGroupId_fkey" FOREIGN KEY ("workspaceId", "classGroupId") REFERENCES "ClassGroup" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClassGroupSubject_workspaceId_subjectId_fkey" FOREIGN KEY ("workspaceId", "subjectId") REFERENCES "Subject" ("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ClassGroupSubject" ("classGroupId", "periodsPerWeek", "subjectId") SELECT "classGroupId", "periodsPerWeek", "subjectId" FROM "ClassGroupSubject";
DROP TABLE "ClassGroupSubject";
ALTER TABLE "new_ClassGroupSubject" RENAME TO "ClassGroupSubject";
CREATE INDEX "ClassGroupSubject_subjectId_idx" ON "ClassGroupSubject"("subjectId");
CREATE INDEX "ClassGroupSubject_workspaceId_idx" ON "ClassGroupSubject"("workspaceId");
CREATE TRIGGER "Schedule_insert_primary_group"
AFTER INSERT ON "Schedule"
BEGIN
  INSERT INTO "ScheduleGroup" ("workspaceId", "scheduleId", "classGroupId", "dayOfWeek", "periodId")
    VALUES (NEW."workspaceId", NEW."id", NEW."classGroupId", NEW."dayOfWeek", NEW."periodId");
END;

CREATE TRIGGER "Schedule_update_primary_group"
AFTER UPDATE OF "classGroupId" ON "Schedule"
WHEN OLD."classGroupId" <> NEW."classGroupId"
BEGIN
  DELETE FROM "ScheduleGroup" WHERE "scheduleId" = NEW."id" AND "classGroupId" = OLD."classGroupId";
  INSERT INTO "ScheduleGroup" ("workspaceId", "scheduleId", "classGroupId", "dayOfWeek", "periodId")
    VALUES (NEW."workspaceId", NEW."id", NEW."classGroupId", NEW."dayOfWeek", NEW."periodId")
    ON CONFLICT ("scheduleId", "classGroupId") DO NOTHING;
END;

-- A broken composite relationship aborts the rebuild before commit.
INSERT INTO "_workspace_scope_guard" SELECT CASE WHEN EXISTS (SELECT 1 FROM pragma_foreign_key_check) THEN 0 ELSE 1 END;
DROP TABLE "_workspace_scope_guard";
COMMIT;
PRAGMA foreign_keys=ON;
