const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const test = require("node:test");

function apply(db, name) {
  db.exec(readFileSync(join(__dirname, "migrations", name, "migration.sql"), "utf8"));
}

function preexistingData(db) {
  for (const migration of ["0000_baseline", "0001_paired_schedule_groups", "0002_admin_session"]) apply(db, migration);
  db.exec(`
    INSERT INTO Admin (id, username, password) VALUES (4, 'test-admin', 'fixture');
    INSERT INTO AdminSession (tokenHash, adminId, expiresAt) VALUES ('fixture', 4, '2099-01-01');
    INSERT INTO Teacher (id, code, name) VALUES (5, 'T01', 'ครูทดสอบ');
    INSERT INTO Subject (id, code, name, periodsPerWeek, isCommon, pairedMode) VALUES (8, 'S01', 'ภาษาไทย', 2, 1, 'SHARED_ROOM');
    INSERT INTO TeacherSubject (teacherId, subjectId) VALUES (5, 8);
    INSERT INTO Room (id, name) VALUES (11, 'ห้องทดสอบ');
    INSERT INTO Period (id, periodNo, startTime, endTime) VALUES (17, 1, '08:00', '09:00');
    INSERT INTO ClassGroup (id, name) VALUES (21, 'A'), (22, 'B');
    INSERT INTO Schedule (id, dayOfWeek, classGroupId, subjectId, roomId, periodId, teacherId) VALUES (30, 1, 21, 8, 11, 17, 5);
    INSERT INTO ScheduleGroup (scheduleId, dayOfWeek, classGroupId, periodId) VALUES (30, 1, 22, 17);
  `);
}

test("workspace migration keeps legacy teacher, timetable, shared lessons and admin session unchanged", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  preexistingData(db);
  const queries = [
    "SELECT * FROM Teacher", "SELECT * FROM Subject", "SELECT * FROM TeacherSubject",
    "SELECT * FROM Schedule", "SELECT * FROM ScheduleGroup ORDER BY classGroupId",
    "SELECT * FROM Admin", "SELECT * FROM AdminSession",
  ];
  const before = queries.map(sql => db.prepare(sql).all());
  apply(db, "0003_workspace_foundation");
  assert.deepEqual(queries.map(sql => db.prepare(sql).all()), before);
  assert.equal(db.prepare("SELECT count(*) AS total FROM Workspace WHERE legacyKey = 'legacy' AND createdBy IS NULL").get().total, 1);
  assert.equal(db.prepare("SELECT count(*) AS total FROM WorkspaceMember").get().total, 0);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("workspace metadata checks account and membership references and invitation lifecycle", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  apply(db, "0003_workspace_foundation");
  db.exec(`
    INSERT INTO UserAccount (id, googleSubject, email) VALUES (4, 'oidc-4', 'owner@example.test'), (5, 'oidc-5', 'viewer@example.test');
    INSERT INTO Workspace (id, name, createdBy) VALUES (2, 'term A', 4), (3, 'term B', 5);
    INSERT INTO WorkspaceMember (workspaceId, userId, role) VALUES (2, 4, 'OWNER'), (3, 5, 'OWNER');
  `);
  assert.throws(() => db.exec("INSERT INTO WorkspaceMember (workspaceId, userId, role) VALUES (2, 5, 'ADMIN')"), /CHECK/);
  assert.throws(() => db.exec("INSERT INTO WorkspaceMember (workspaceId, userId, role) VALUES (99, 5, 'VIEWER')"), /FOREIGN KEY/);
  assert.throws(() => db.exec("INSERT INTO WorkspaceMember (workspaceId, userId, role) VALUES (2, 4, 'VIEWER')"), /UNIQUE/);
  const base = "INSERT INTO WorkspaceInvitation (workspaceId, email, role, tokenHash, invitedBy, expiresAt) VALUES";
  assert.throws(() => db.exec(base + " (2, 'viewer@example.test', 'OWNER', 'owner-token', 4, '2099-01-01')"), /CHECK/);
  db.exec(base + " (2, 'viewer@example.test', 'VIEWER', 'fixture-hash', 4, '2099-01-01')");
  assert.throws(() => db.exec("UPDATE WorkspaceInvitation SET status='ACCEPTED'"), /CHECK/);
  db.exec("UPDATE WorkspaceInvitation SET status='ACCEPTED', acceptedAt=CURRENT_TIMESTAMP, acceptedByUserId=5");
  assert.equal(db.prepare("SELECT acceptedByUserId FROM WorkspaceInvitation").get().acceptedByUserId, 5);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("per-group subjects are opt-in and reject duplicate, fractional and orphaned rules", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  preexistingData(db);
  apply(db, "0003_workspace_foundation");
  const before = db.prepare("SELECT * FROM ScheduleGroup ORDER BY classGroupId").all();
  apply(db, "0004_class_group_subject_requirements");
  assert.deepEqual(db.prepare("SELECT * FROM ScheduleGroup ORDER BY classGroupId").all(), before);
  assert.equal(db.prepare("SELECT count(*) AS total FROM ClassGroupSubject").get().total, 0);
  assert.throws(() => db.exec("INSERT INTO ClassGroupSubject VALUES (21,8,1.5)"), /CHECK/);
  assert.throws(() => db.exec("INSERT INTO ClassGroupSubject VALUES (99,8,1)"), /FOREIGN KEY/);
  db.exec("INSERT INTO ClassGroupSubject VALUES (21,8,2), (22,8,3)");
  assert.throws(() => db.exec("INSERT INTO ClassGroupSubject VALUES (21,8,3)"), /UNIQUE/);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
