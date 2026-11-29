const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const ts = require("typescript");

function fixture(activeWorkspace, expiresAt = new Date("2099-01-01")) {
  const output = ts.transpileModule(readFileSync(join(__dirname, "workspace-session.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const modules = {
    "next/server": { NextResponse: { json: (body, init) => ({ body, status: init.status }) } },
    "./auth": { requestTokenHash: request => request.token ?? null },
    "./prisma": { prisma: { adminSession: { findUnique: async ({ where }) =>
      where.tokenHash === "session" ? { adminId: 7, activeWorkspace, expiresAt } : null,
    } } },
    "./workspace-prisma": { LEGACY_WORKSPACE_ID: 1, workspacePrisma: id => ({ id }) },
  };
  const exports = {};
  new Function("exports", "require", output)(exports, name => modules[name]);
  return (workspace, token = "session") => exports.resolveBusinessWorkspace({
    token, headers: new Headers(workspace ? { "x-timetable-workspace": String(workspace) } : {}),
  });
}

test("workspace header is a concurrency check and cannot grant workspace access", async () => {
  const owner = fixture({ id: 2, adminOwnerId: 7, archivedAt: null });
  assert.equal((await owner(2)).prisma.id, 2);
  assert.equal((await owner(1)).error.status, 409);
  assert.equal((await owner()).error.status, 409);
  const wrongOwner = fixture({ id: 2, adminOwnerId: 8, archivedAt: null });
  assert.equal((await wrongOwner(2)).error.status, 409);
  assert.equal((await wrongOwner(1)).prisma.id, 1);
});

test("archived workspace invalidates old pages and expired sessions cannot read any workspace", async () => {
  const archived = fixture({ id: 2, adminOwnerId: 7, archivedAt: new Date() });
  assert.equal((await archived(2)).error.status, 409);
  assert.equal((await archived(1)).prisma.id, 1);
  assert.equal((await archived(1, "forged")).error.status, 401);
  const expired = fixture({ id: 2, adminOwnerId: 7, archivedAt: null }, new Date(0));
  assert.equal((await expired(2)).error.status, 401);
});
