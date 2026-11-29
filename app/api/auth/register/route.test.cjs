const assert = require("node:assert/strict");
const { createHash, generateKeyPairSync, sign } = require("node:crypto");
const { mkdtempSync, readFileSync, rmdirSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { test } = require("node:test");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const ts = require("typescript");

const projectRoot = resolve(__dirname, "../../../..");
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
  "20261129_group_calendar_rules",
  "20261130_email_password_registration",
];

function applyMigration(db, name) {
  db.exec(readFileSync(join(projectRoot, "prisma/migrations", name, "migration.sql"), "utf8"));
}

function transpile(relPath, modules) {
  const source = readFileSync(join(projectRoot, relPath), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const exported = {};
  new Function("exports", "require", output)(exported, name => {
    if (name in modules) return modules[name];
    return require(name);
  });
  return exported;
}

function makeNextResponse() {
  function wrap(body, status, headers, location) {
    const cookieValues = new Map();
    return {
      body,
      status,
      location,
      headers: new Headers(headers ?? {}),
      cookieValues,
      cookies: {
        set: (name, value, attrs) => cookieValues.set(name, { value, ...attrs }),
      },
    };
  }
  return {
    json: (body, init = {}) => wrap(body, init.status ?? 200, init.headers, null),
    redirect: (url, init = {}) => wrap(null, init.status ?? 307, init.headers, String(url)),
  };
}

function makeReq({
  method = "POST",
  body,
  userToken,
  adminToken,
  cookies = {},
  origin = "https://timetable.example",
  ip = "198.51.100.10",
  contentType = "application/json",
  workspaceHeader,
  url = "https://timetable.example/",
} = {}) {
  const cookiesMap = new Map();
  for (const [k, v] of Object.entries(cookies)) cookiesMap.set(k, { value: v });
  if (userToken) cookiesMap.set("user_session", { value: userToken });
  if (adminToken) cookiesMap.set("admin_session", { value: adminToken });

  const headers = new Headers();
  if (origin) headers.set("origin", origin);
  if (ip) headers.set("x-forwarded-for", ip);
  if (body !== undefined && contentType) headers.set("content-type", contentType);
  if (workspaceHeader !== undefined && workspaceHeader !== null) {
    headers.set("x-timetable-workspace", String(workspaceHeader));
  }

  const rawBody = body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body);
  const encoded = new TextEncoder().encode(rawBody);
  const stream = body === undefined
    ? null
    : new ReadableStream({
        start(controller) {
          controller.enqueue(encoded);
          controller.close();
        },
      });

  return {
    method,
    url,
    nextUrl: new URL(url),
    headers,
    cookies: { get: name => cookiesMap.get(name) },
    body: stream,
    text: async () => rawBody,
    json: async () => body,
  };
}

function signTestJwt(privateKey, header, payload) {
  const rawHeader = Buffer.from(JSON.stringify(header), "utf8").toString("base64url");
  const rawPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign("RSA-SHA256", Buffer.from(`${rawHeader}.${rawPayload}`, "utf8"), privateKey).toString("base64url");
  return `${rawHeader}.${rawPayload}.${signature}`;
}

async function setupHarness(t) {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const publicJwk = { ...publicKey.export({ format: "jwk" }), kid: "reg-test-key", alg: "RS256", use: "sig" };

  const folder = mkdtempSync(join(tmpdir(), "email-reg-test-"));
  const dbPath = join(folder, "fixture.db");
  const sqlite = new DatabaseSync(dbPath);
  try {
    migrations.forEach(name => applyMigration(sqlite, name));
    sqlite.exec(`
      INSERT INTO Admin (id, username, password) VALUES (1, 'admin', 'hash');
      INSERT INTO UserAccount (id, googleSubject, email, emailVerifiedAt, displayName)
        VALUES (10, 'sub-google-owner', 'owner@school.test', CURRENT_TIMESTAMP, 'Google Owner');
      INSERT INTO Workspace (id, name, createdBy) VALUES (2, 'ชุดของ Owner', 10);
      INSERT INTO WorkspaceMember (workspaceId, userId, role) VALUES (2, 10, 'OWNER');
      INSERT INTO Teacher (workspaceId, id, code, name) VALUES (2, 101, 'T101', 'ครูตัวอย่าง');
    `);
  } finally {
    sqlite.close();
  }

  const root = new PrismaClient({ datasources: { db: { url: "file:" + dbPath.replaceAll("\\", "/") } } });
  const prevEnv = {
    APP_ORIGIN: process.env.APP_ORIGIN,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  };
  process.env.APP_ORIGIN = "https://timetable.example";
  process.env.GOOGLE_CLIENT_ID = "google-client-id.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "google-client-secret-fixture";

  const prevFetch = globalThis.fetch;
  let nextIdToken = "";
  globalThis.fetch = async url => {
    const href = String(url);
    if (href === "https://www.googleapis.com/oauth2/v3/certs") {
      return { ok: true, json: async () => ({ keys: [publicJwk] }) };
    }
    if (href === "https://oauth2.googleapis.com/token") {
      return { ok: true, json: async () => ({ id_token: nextIdToken }) };
    }
    throw new Error(`Unexpected fetch: ${href}`);
  };

  t.after(async () => {
    globalThis.fetch = prevFetch;
    process.env.APP_ORIGIN = prevEnv.APP_ORIGIN;
    process.env.GOOGLE_CLIENT_ID = prevEnv.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_SECRET = prevEnv.GOOGLE_CLIENT_SECRET;
    await root.$disconnect();
    for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(dbPath + suffix, { force: true });
    rmdirSync(folder);
  });

  const nextServer = { NextResponse: makeNextResponse() };
  const auth = transpile("lib/auth.ts", { "next/server": nextServer, "./prisma": { prisma: root } });
  const rateLimit = transpile("lib/rate-limit.ts", {});
  const reqJson = transpile("lib/request-json.ts", {});
  const schedData = transpile("app/api/schedules/data.ts", {});
  const wp = transpile("lib/workspace-prisma.ts", { "./prisma": { prisma: root } });
  const cloneMod = transpile("lib/workspace-clone.ts", {});
  const googleOidc = transpile("lib/google-oidc.ts", { "./auth": auth });

  const wsExports = {};
  const authzExports = {};
  const wsSource = readFileSync(join(projectRoot, "lib/workspace-session.ts"), "utf8");
  new Function("exports", "require", ts.transpileModule(wsSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(wsExports, name => ({
    "./auth": auth,
    "./prisma": { prisma: root },
    "./workspace-prisma": wp,
    "./authorization": authzExports,
  }[name] ?? require(name)));
  const authzSource = readFileSync(join(projectRoot, "lib/authorization.ts"), "utf8");
  new Function("exports", "require", ts.transpileModule(authzSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(authzExports, name => ({
    "next/server": nextServer,
    "./auth": auth,
    "./prisma": { prisma: root },
    "./workspace-prisma": wp,
    "./workspace-session": wsExports,
  }[name] ?? require(name)));

  const registerRoute = transpile("app/api/auth/register/route.ts", {
    bcryptjs: bcrypt,
    "next/server": nextServer,
    "@/lib/auth": auth,
    "@/lib/prisma": { prisma: root },
    "@/lib/rate-limit": rateLimit,
    "@/lib/request-json": reqJson,
    "@/app/api/schedules/data": schedData,
  });
  const emailLoginRoute = transpile("app/api/auth/email-login/route.ts", {
    bcryptjs: bcrypt,
    "next/server": nextServer,
    "@/lib/auth": auth,
    "@/lib/prisma": { prisma: root },
    "@/lib/rate-limit": rateLimit,
    "@/lib/request-json": reqJson,
    "@/app/api/schedules/data": schedData,
  });
  const logoutRoute = transpile("app/api/auth/logout/route.ts", {
    "next/server": nextServer,
    "@/lib/auth": auth,
  });
  const workspacesRoute = transpile("app/api/workspaces/route.ts", {
    "next/server": nextServer,
    "@/lib/auth": auth,
    "@/lib/prisma": { prisma: root },
    "@/lib/workspace-session": wsExports,
    "@/lib/workspace-clone": cloneMod,
    "@/lib/request-json": reqJson,
    "../schedules/data": schedData,
  });
  const invitationsRoute = transpile("app/api/workspaces/[id]/invitations/route.ts", {
    "next/server": nextServer,
    "@/lib/auth": auth,
    "@/lib/authorization": authzExports,
    "@/lib/prisma": { prisma: root },
    "@/lib/request-json": reqJson,
    "@/app/api/schedules/data": schedData,
  });
  const acceptRoute = transpile("app/api/invitations/accept/route.ts", {
    "next/server": nextServer,
    "@/lib/auth": auth,
    "@/lib/prisma": { prisma: root },
    "@/lib/request-json": reqJson,
    "@/lib/workspace-session": wsExports,
    "@/app/api/schedules/data": schedData,
  });
  const teacherAccountsRoute = transpile("app/api/workspaces/[id]/teacher-accounts/route.ts", {
    "next/server": nextServer,
    "@/lib/authorization": authzExports,
    "@/lib/prisma": { prisma: root },
    "@/lib/request-json": reqJson,
    "@/app/api/schedules/data": schedData,
  });
  const googleStartRoute = transpile("app/api/auth/google/start/route.ts", {
    "next/server": nextServer,
    "@/lib/auth": auth,
    "@/lib/google-oidc": googleOidc,
  });
  const googleCallbackRoute = transpile("app/api/auth/google/callback/route.ts", {
    "next/server": nextServer,
    "@/lib/auth": auth,
    "@/lib/google-oidc": googleOidc,
    "@/lib/prisma": { prisma: root },
  });

  function setGoogleIdToken(overrides) {
    const nowSec = Math.floor(Date.now() / 1000);
    nextIdToken = signTestJwt(
      privateKey,
      { alg: "RS256", typ: "JWT", kid: "reg-test-key" },
      {
        iss: "https://accounts.google.com",
        aud: process.env.GOOGLE_CLIENT_ID,
        sub: "sub-new-google",
        email: "newuser@school.test",
        email_verified: true,
        name: "New Google User",
        nonce: "",
        iat: nowSec - 10,
        exp: nowSec + 300,
        ...overrides,
      },
    );
  }

  return {
    root,
    auth,
    rateLimit,
    googleOidc,
    authz: authzExports,
    registerRoute,
    emailLoginRoute,
    logoutRoute,
    workspacesRoute,
    invitationsRoute,
    acceptRoute,
    teacherAccountsRoute,
    googleStartRoute,
    googleCallbackRoute,
    setGoogleIdToken,
  };
}

test("email registration creates hashed UserAccount, allows own workspace, supports logout and email login, and isolates other workspaces", async t => {
  const h = await setupHarness(t);

  // Register new account
  const regRes = await h.registerRoute.POST(makeReq({
    body: {
      displayName: "ครูทดสอบ",
      email: "NewMember@School.Test",
      password: "Password123!",
      confirmPassword: "Password123!",
    },
  }));
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.ok, true);

  const sessionToken = regRes.cookieValues.get("user_session").value;
  assert.equal(sessionToken.length, 43);

  const stored = await h.root.userAccount.findUnique({ where: { email: "newmember@school.test" } });
  assert.ok(stored);
  assert.equal(stored.googleSubject, null);
  assert.equal(stored.emailVerifiedAt, null);
  assert.notEqual(stored.passwordHash, "Password123!");
  assert.match(stored.passwordHash, /^\$2[ab]\$10\$/);
  assert.equal(await bcrypt.compare("Password123!", stored.passwordHash), true);

  // Can create own workspace and becomes OWNER
  const createWs = await h.workspacesRoute.POST(makeReq({
    userToken: sessionToken,
    body: { action: "create", name: "ชุดงานของฉัน" },
  }));
  assert.equal(createWs.status, 201);
  const ownWsId = createWs.body.id;

  // Cannot open legacy (1) or another user's workspace (2)
  for (const foreignId of [1, 2]) {
    const sel = await h.workspacesRoute.POST(makeReq({
      userToken: sessionToken,
      body: { action: "select", id: foreignId },
    }));
    assert.equal(sel.status, 404);
    const denied = await h.authz.authorizeWorkspaceAccess(
      makeReq({ method: "GET", userToken: sessionToken, workspaceHeader: foreignId }),
      "workspace:read",
      { workspaceId: foreignId },
    );
    assert.equal(denied.ok, false);
    assert.equal(denied.error.status, 403);
  }

  // Logout revokes session
  const logoutRes = await h.logoutRoute.POST(makeReq({ userToken: sessionToken }));
  assert.equal(logoutRes.status, 200);
  assert.equal(await h.auth.readUserSession(makeReq({ userToken: sessionToken })), null);

  // Wrong password is rejected with 401
  const badLogin = await h.emailLoginRoute.POST(makeReq({
    body: { email: "newmember@school.test", password: "WrongPassword!" },
  }));
  assert.equal(badLogin.status, 401);

  // Login back with registered email & password succeeds and restores own workspace
  const okLogin = await h.emailLoginRoute.POST(makeReq({
    body: { email: "NEWMEMBER@SCHOOL.TEST", password: "Password123!" },
  }));
  assert.equal(okLogin.status, 200);
  const loginToken = okLogin.cookieValues.get("user_session").value;
  const listRes = await h.workspacesRoute.GET(makeReq({ method: "GET", userToken: loginToken }));
  assert.equal(listRes.status, 200);
  assert.deepEqual(listRes.body.workspaces.map(w => w.id), [ownWsId]);
  assert.equal(listRes.body.activeId, ownWsId);
});

test("prevents concurrent duplicate registration, blocks unverified email from invitations/teacher linking, and never auto-links Google and password accounts", async t => {
  const h = await setupHarness(t);

  // Concurrent duplicate registration succeeds once and rejects the second with 409.
  const [r1, r2] = await Promise.all([
    h.registerRoute.POST(makeReq({
      ip: "198.51.100.20",
      body: { email: "race@school.test", password: "Password123!", confirmPassword: "Password123!" },
    })),
    h.registerRoute.POST(makeReq({
      ip: "198.51.100.21",
      body: { email: "race@school.test", password: "Password123!", confirmPassword: "Password123!" },
    })),
  ]);
  assert.deepEqual([r1.status, r2.status].sort((a, b) => a - b), [201, 409]);
  const winnerToken = (r1.status === 201 ? r1 : r2).cookieValues.get("user_session").value;

  // Owner (Google verified) invites race@school.test and tries to link TeacherAccount.
  const ownerSess = await h.auth.createUserSession(10, makeReq({ method: "GET" }), 2);
  const invRes = await h.invitationsRoute.POST(
    makeReq({ userToken: ownerSess.token, body: { email: "race@school.test", role: "EDITOR" } }),
    { params: { id: "2" } },
  );
  assert.equal(invRes.status, 201);
  const invToken = new URL(invRes.body.inviteUrl).searchParams.get("token");

  // Unverified password account cannot accept email-matched invitation (403).
  const acceptUnverified = await h.acceptRoute.POST(makeReq({
    userToken: winnerToken,
    body: { token: invToken },
  }));
  assert.equal(acceptUnverified.status, 403);

  // Unverified password account cannot be linked as TeacherAccount by email (403).
  const linkUnverified = await h.teacherAccountsRoute.POST(
    makeReq({ userToken: ownerSess.token, body: { teacherId: 101, email: "race@school.test" } }),
    { params: { id: "2" } },
  );
  assert.equal(linkUnverified.status, 403);

  // Google login with the same email as a password account must NOT auto-link (409).
  const gStart = await h.googleStartRoute.GET(makeReq({ method: "GET", url: "https://timetable.example/api/auth/google/start" }));
  const gFlowRaw = gStart.cookieValues.get("google_oidc_flow").value;
  const gFlow = h.googleOidc.decodeOidcFlowCookie(gFlowRaw);
  h.setGoogleIdToken({ nonce: gFlow.nonce, sub: "sub-conflict-1", email: "race@school.test" });
  const gCb = await h.googleCallbackRoute.GET(makeReq({
    method: "GET",
    url: `https://timetable.example/api/auth/google/callback?code=c&state=${encodeURIComponent(gFlow.state)}`,
    cookies: { google_oidc_flow: gFlowRaw },
  }));
  assert.equal(gCb.status, 409);
  const raceAccount = await h.root.userAccount.findUnique({ where: { email: "race@school.test" } });
  assert.equal(raceAccount.googleSubject, null);

  // Password registration with an existing Google email must be rejected (409), and email-login returns 401.
  const dupGoogle = await h.registerRoute.POST(makeReq({
    ip: "198.51.100.22",
    body: { email: "owner@school.test", password: "Password123!", confirmPassword: "Password123!" },
  }));
  assert.equal(dupGoogle.status, 409);

  const googlePwLogin = await h.emailLoginRoute.POST(makeReq({
    ip: "198.51.100.22",
    body: { email: "owner@school.test", password: "Password123!" },
  }));
  assert.equal(googlePwLogin.status, 401);
});

test("enforces Origin, payload limits, and rate limits on register and email-login", async t => {
  const h = await setupHarness(t);

  // Foreign origin rejected (403)
  assert.equal((await h.registerRoute.POST(makeReq({
    origin: "https://evil.example",
    body: { email: "a@school.test", password: "Password123!", confirmPassword: "Password123!" },
  }))).status, 403);
  assert.equal((await h.emailLoginRoute.POST(makeReq({
    origin: "https://evil.example",
    body: { email: "a@school.test", password: "Password123!" },
  }))).status, 403);

  // Oversized payload rejected (413)
  assert.equal((await h.registerRoute.POST(makeReq({
    body: JSON.stringify({ email: "a@school.test", password: "Password123!", confirmPassword: "Password123!", pad: "x".repeat(5000) }),
  }))).status, 413);

  // Register rate limit (max 5 per email per 15 min -> 6th returns 429)
  for (let i = 0; i < 5; i++) {
    const res = await h.registerRoute.POST(makeReq({
      ip: `198.51.100.${50 + i}`,
      body: { email: "limited@school.test", password: "Password123!", confirmPassword: "Password123!" },
    }));
    assert.equal(res.status, i === 0 ? 201 : 409);
  }
  const regLimited = await h.registerRoute.POST(makeReq({
    ip: "198.51.100.99",
    body: { email: "limited@school.test", password: "Password123!", confirmPassword: "Password123!" },
  }));
  assert.equal(regLimited.status, 429);
  assert.ok(Number(regLimited.headers.get("retry-after")) >= 1);

  // Email-login rate limit (max 10 failed attempts per ip:email -> 11th returns 429)
  for (let i = 0; i < 10; i++) {
    const res = await h.emailLoginRoute.POST(makeReq({
      ip: "203.0.113.7",
      body: { email: "limited@school.test", password: "WrongPassword!" },
    }));
    assert.equal(res.status, 401);
  }
  const loginLimited = await h.emailLoginRoute.POST(makeReq({
    ip: "203.0.113.7",
    body: { email: "limited@school.test", password: "Password123!" },
  }));
  assert.equal(loginLimited.status, 429);
  assert.ok(Number(loginLimited.headers.get("retry-after")) >= 1);
});
