const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { mkdtempSync, readFileSync, rmdirSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { test } = require("node:test");
const { PrismaClient } = require("@prisma/client");
const ts = require("typescript");

const migrations = [
  "0000_baseline",
  "0001_paired_schedule_groups",
  "0002_admin_session",
  "0003_workspace_foundation",
  "0004_class_group_subject_requirements",
  "0005_workspace_data_scope",
  "0006_subject_year_eligibility",
  "0007_admin_workspace_selection",
  "0008_user_session_teacher_account",
];

function applyMigration(db, name) {
  db.exec(readFileSync(join(__dirname, "../prisma/migrations", name, "migration.sql"), "utf8"));
}

function sha256(token) {
  return createHash("sha256").update(token).digest("hex");
}

function transpileLocal(fileName, modules) {
  const source = readFileSync(join(__dirname, fileName), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exported = {};
  new Function("exports", "require", output)(exported, name => {
    if (name in modules) return modules[name];
    return require(name);
  });
  return exported;
}

function makeNextResponse() {
  return {
    json: (body, init = {}) => ({
      body,
      status: init.status ?? 200,
      headers: new Headers(init.headers ?? {}),
    }),
  };
}

function makeRequest({ adminToken, userToken, workspaceHeader, method = "GET", origin = "http://localhost:3000" } = {}) {
  const cookiesMap = new Map();
  if (adminToken) cookiesMap.set("admin_session", { value: adminToken });
  if (userToken) cookiesMap.set("user_session", { value: userToken });
  const headers = new Headers();
  if (workspaceHeader !== undefined && workspaceHeader !== null) {
    headers.set("x-timetable-workspace", String(workspaceHeader));
  }
  if (origin) headers.set("origin", origin);
  return {
    method,
    headers,
    cookies: { get: name => cookiesMap.get(name) },
  };
}

async function setupHarness(t) {
  const folder = mkdtempSync(join(tmpdir(), "authz-test-"));
  const dbPath = join(folder, "fixture.db");
  const sqlite = new DatabaseSync(dbPath);
  try {
    migrations.forEach(name => applyMigration(sqlite, name));
    sqlite.exec(`
      INSERT INTO Admin (id, username, password) VALUES (1, 'legacy-admin', 'hash');
      INSERT INTO UserAccount (id, googleSubject, email, displayName) VALUES
        (10, 'sub-owner', 'owner@school.test', 'Owner User'),
        (11, 'sub-editor', 'editor@school.test', 'Editor User'),
        (12, 'sub-viewer', 'viewer@school.test', 'Viewer User'),
        (13, 'sub-teacher', 'teacher@school.test', 'Teacher User'),
        (14, 'sub-outsider', 'outsider@school.test', 'Outsider User');

      INSERT INTO Workspace (id, name, createdBy) VALUES
        (2, 'ชุดงาน Google A', 10),
        (3, 'ชุดงาน Google B', 10);

      INSERT INTO Workspace (id, name, adminOwnerId) VALUES
        (4, 'ชุดงาน Admin เดิม', 1);

      INSERT INTO WorkspaceMember (workspaceId, userId, role) VALUES
        (2, 10, 'OWNER'),
        (2, 11, 'EDITOR'),
        (2, 12, 'VIEWER'),
        (3, 10, 'OWNER');

      INSERT INTO Teacher (workspaceId, id, code, name) VALUES
        (2, 101, 'T101', 'ครูสมชาย'),
        (2, 102, 'T102', 'ครูสมหญิง'),
        (3, 201, 'T201', 'ครูชุด B');

      INSERT INTO TeacherAccount (workspaceId, teacherId, userId) VALUES
        (2, 101, 13);
    `);
  } finally {
    sqlite.close();
  }

  const root = new PrismaClient({ datasources: { db: { url: "file:" + dbPath.replaceAll("\\", "/") } } });
  const prevOrigin = process.env.APP_ORIGIN;
  process.env.APP_ORIGIN = "http://localhost:3000";

  t.after(async () => {
    process.env.APP_ORIGIN = prevOrigin;
    await root.$disconnect();
    for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(dbPath + suffix, { force: true });
    rmdirSync(folder);
  });

  const nextServer = { NextResponse: makeNextResponse() };
  const auth = transpileLocal("auth.ts", {
    "next/server": nextServer,
    "./prisma": { prisma: root },
  });
  const wp = transpileLocal("workspace-prisma.ts", {
    "./prisma": { prisma: root },
  });
  const wsSession = transpileLocal("workspace-session.ts", {
    "next/server": nextServer,
    "./auth": auth,
    "./prisma": { prisma: root },
    "./workspace-prisma": wp,
  });
  const authz = transpileLocal("authorization.ts", {
    "next/server": nextServer,
    "./auth": auth,
    "./prisma": { prisma: root },
    "./workspace-prisma": wp,
    "./workspace-session": wsSession,
  });

  async function issueUserToken(userId, activeWorkspaceId, expiresAt = new Date("2099-01-01")) {
    const token = createHash("sha256").update(`user-${userId}-${Math.random()}`).digest("base64url");
    await root.userSession.create({
      data: { tokenHash: sha256(token), userId, activeWorkspaceId, expiresAt },
    });
    return token;
  }

  async function issueAdminToken(adminId, activeWorkspaceId, expiresAt = new Date("2099-01-01")) {
    const token = createHash("sha256").update(`admin-${adminId}-${Math.random()}`).digest("base64url");
    await root.adminSession.create({
      data: { tokenHash: sha256(token), adminId, activeWorkspaceId, expiresAt },
    });
    return token;
  }

  return { root, authz, wsSession, issueUserToken, issueAdminToken };
}

test("enforces Owner, Editor, Viewer, and TeacherAccount permissions and keeps Prisma isolated", async t => {
  const { authz, wsSession, issueUserToken } = await setupHarness(t);

  const ownerToken = await issueUserToken(10, 2);
  const editorToken = await issueUserToken(11, 2);
  const viewerToken = await issueUserToken(12, 2);
  const teacherToken = await issueUserToken(13, 2);

  // Owner can manage, write, read, and inspect teacher schedules.
  for (const perm of ["workspace:manage", "workspace:write", "workspace:read", "teacher:read_own"]) {
    const res = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: ownerToken, workspaceHeader: 2 }), perm);
    assert.equal(res.ok, true);
    assert.equal(res.role, "OWNER");
  }

  // Editor can write and read, but cannot manage workspace/members.
  assert.equal((await authz.authorizeWorkspaceAccess(makeRequest({ userToken: editorToken, workspaceHeader: 2 }), "workspace:write")).ok, true);
  assert.equal((await authz.authorizeWorkspaceAccess(makeRequest({ userToken: editorToken, workspaceHeader: 2 }), "workspace:read")).ok, true);
  const editorManage = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: editorToken, workspaceHeader: 2 }), "workspace:manage");
  assert.equal(editorManage.ok, false);
  assert.equal(editorManage.error.status, 403);

  // Viewer can read, but cannot write or manage.
  assert.equal((await authz.authorizeWorkspaceAccess(makeRequest({ userToken: viewerToken, workspaceHeader: 2 }), "workspace:read")).ok, true);
  for (const perm of ["workspace:write", "workspace:manage"]) {
    const denied = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: viewerToken, workspaceHeader: 2, method: "POST" }), perm);
    assert.equal(denied.ok, false);
    assert.equal(denied.error.status, 403);
  }

  // TeacherAccount can only read own teacher schedule and cannot access draft/admin workspace APIs.
  const ownOk = await authz.authorizeWorkspaceAccess(
    makeRequest({ userToken: teacherToken, workspaceHeader: 2 }),
    "teacher:read_own",
    { teacherId: 101 },
  );
  assert.equal(ownOk.ok, true);
  assert.equal(ownOk.role, "TEACHER");
  assert.equal(ownOk.teacherId, 101);

  const otherTeacher = await authz.authorizeWorkspaceAccess(
    makeRequest({ userToken: teacherToken, workspaceHeader: 2 }),
    "teacher:read_own",
    { teacherId: 102 },
  );
  assert.equal(otherTeacher.ok, false);
  assert.equal(otherTeacher.error.status, 403);

  for (const perm of ["workspace:read", "workspace:write", "workspace:manage"]) {
    const denied = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: teacherToken, workspaceHeader: 2 }), perm);
    assert.equal(denied.ok, false);
    assert.equal(denied.error.status, 403);
  }
  const bizTeacher = await wsSession.resolveBusinessWorkspace(makeRequest({ userToken: teacherToken, workspaceHeader: 2 }));
  assert.equal(bizTeacher.error.status, 403);

  // Scoped Prisma writes via Owner stay isolated between workspace 2 and workspace 3.
  const ws2Ctx = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: ownerToken, workspaceHeader: 2, method: "POST" }), "workspace:write");
  assert.equal(ws2Ctx.ok, true);
  await ws2Ctx.prisma.subject.create({ data: { code: "CS101", name: "วิทยาการ", periodsPerWeek: 2 } });

  const ownerWs3Token = await issueUserToken(10, 3);
  const ws3Ctx = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: ownerWs3Token, workspaceHeader: 3 }), "workspace:read");
  assert.equal(ws3Ctx.ok, true);
  assert.equal((await ws3Ctx.prisma.subject.findMany()).length, 0);
  assert.equal((await ws2Ctx.prisma.subject.findMany()).length, 1);
});

test("rejects outsiders, revoked members, expired sessions, workspace mismatch, and legacy admin accessing Google workspaces", async t => {
  const { root, authz, issueUserToken, issueAdminToken } = await setupHarness(t);

  // Outsider cannot access workspace 2 even if set as activeWorkspaceId or passed in options/header.
  const outsiderToken = await issueUserToken(14, 2);
  const outsiderRes = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: outsiderToken, workspaceHeader: 2 }), "workspace:read");
  assert.equal(outsiderRes.ok, false);
  assert.equal(outsiderRes.error.status, 403);
  const outsiderDirect = await authz.authorizeWorkspaceAccess(
    makeRequest({ userToken: outsiderToken, workspaceHeader: 2 }),
    "workspace:read",
    { workspaceId: 2 },
  );
  assert.equal(outsiderDirect.ok, false);
  assert.equal(outsiderDirect.error.status, 403);

  // Revoking membership immediately blocks subsequent requests with the existing session.
  const editorToken = await issueUserToken(11, 2);
  assert.equal((await authz.authorizeWorkspaceAccess(makeRequest({ userToken: editorToken, workspaceHeader: 2 }), "workspace:write")).ok, true);
  await root.workspaceMember.delete({ where: { workspaceId_userId: { workspaceId: 2, userId: 11 } } });
  const afterRevoke = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: editorToken, workspaceHeader: 2 }), "workspace:read");
  assert.equal(afterRevoke.ok, false);
  assert.equal(afterRevoke.error.status, 403);

  // Expired user session and forged/missing session return 401.
  const expiredToken = await issueUserToken(10, 2, new Date(0));
  const expiredRes = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: expiredToken, workspaceHeader: 2 }), "workspace:read");
  assert.equal(expiredRes.ok, false);
  assert.equal(expiredRes.error.status, 401);

  const noAuthRes = await authz.authorizeWorkspaceAccess(makeRequest({ workspaceHeader: 2 }), "workspace:read");
  assert.equal(noAuthRes.ok, false);
  assert.equal(noAuthRes.error.status, 401);

  // Mismatched workspace header returns 409.
  const ownerToken = await issueUserToken(10, 2);
  const mismatchRes = await authz.authorizeWorkspaceAccess(makeRequest({ userToken: ownerToken, workspaceHeader: 3 }), "workspace:read");
  assert.equal(mismatchRes.ok, false);
  assert.equal(mismatchRes.error.status, 409);
  assert.equal(mismatchRes.error.headers.get("x-timetable-workspace-mismatch"), "1");

  // Legacy admin keeps access to legacy workspace (1) and own workspace (4), but is denied on Google workspace (2).
  const adminLegacyToken = await issueAdminToken(1, 1);
  const legacyOk = await authz.authorizeWorkspaceAccess(makeRequest({ adminToken: adminLegacyToken, workspaceHeader: 1 }), "workspace:manage");
  assert.equal(legacyOk.ok, true);
  assert.equal(legacyOk.role, "LEGACY_ADMIN");

  const adminOwnToken = await issueAdminToken(1, 4);
  const ownAdminOk = await authz.authorizeWorkspaceAccess(makeRequest({ adminToken: adminOwnToken, workspaceHeader: 4 }), "workspace:manage");
  assert.equal(ownAdminOk.ok, true);
  assert.equal(ownAdminOk.workspaceId, 4);

  const adminGoogleDenied = await authz.authorizeWorkspaceAccess(
    makeRequest({ adminToken: adminLegacyToken, workspaceHeader: 2 }),
    "workspace:read",
    { workspaceId: 2 },
  );
  assert.equal(adminGoogleDenied.ok, false);
  assert.equal(adminGoogleDenied.error.status, 403);
});
