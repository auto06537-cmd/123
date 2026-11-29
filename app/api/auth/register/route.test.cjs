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
  peerIp = "10.0.0.1",
  forwardedFor,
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
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);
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
    ip: peerIp,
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

async function setupHarness(t, opts = {}) {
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
    TRUSTED_PROXY_IPS: process.env.TRUSTED_PROXY_IPS,
    TRUSTED_PROXY_HEADER: process.env.TRUSTED_PROXY_HEADER,
    AUTH_MAX_CONCURRENT_BCRYPT: process.env.AUTH_MAX_CONCURRENT_BCRYPT,
    NODE_ENV: process.env.NODE_ENV,
    AUTH_DEV_EXPOSE_VERIFICATION_LINK: process.env.AUTH_DEV_EXPOSE_VERIFICATION_LINK,
  };
  process.env.APP_ORIGIN = "https://timetable.example";
  process.env.GOOGLE_CLIENT_ID = "google-client-id.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "google-client-secret-fixture";
  process.env.TRUSTED_PROXY_IPS = opts.trustedProxyIps ?? "";
  process.env.TRUSTED_PROXY_HEADER = opts.trustedProxyHeader ?? "x-forwarded-for";
  process.env.AUTH_MAX_CONCURRENT_BCRYPT = String(opts.maxConcurrentBcrypt ?? 4);
  process.env.NODE_ENV = opts.nodeEnv ?? "test";
  process.env.AUTH_DEV_EXPOSE_VERIFICATION_LINK = "";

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
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await root.$disconnect();
    for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(dbPath + suffix, { force: true });
    rmdirSync(folder);
  });

  const bcryptImpl = opts.bcryptImpl ?? bcrypt;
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
    bcryptjs: bcryptImpl,
    "next/server": nextServer,
    "@/lib/auth": auth,
    "@/lib/prisma": { prisma: root },
    "@/lib/rate-limit": rateLimit,
    "@/lib/request-json": reqJson,
    "@/app/api/schedules/data": schedData,
  });
  const verifyEmailRoute = transpile("app/api/auth/verify-email/route.ts", {
    "next/server": nextServer,
    "@/lib/auth": auth,
    "@/lib/prisma": { prisma: root },
    "@/lib/rate-limit": rateLimit,
    "@/lib/request-json": reqJson,
    "@/app/api/schedules/data": schedData,
  });
  const emailLoginRoute = transpile("app/api/auth/email-login/route.ts", {
    bcryptjs: bcryptImpl,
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
    verifyEmailRoute,
    emailLoginRoute,
    logoutRoute,
    workspacesRoute,
    invitationsRoute,
    acceptRoute,
    googleStartRoute,
    googleCallbackRoute,
    setGoogleIdToken,
  };
}

test("pending registration requires one-time verification link, then allows invitation acceptance, own workspace, logout and email login", async t => {
  const h = await setupHarness(t);

  // 1. Register enters PendingRegistration (202), does NOT create UserAccount or session yet.
  const regRes = await h.registerRoute.POST(makeReq({
    body: {
      displayName: "ครูทดสอบ",
      email: "NewMember@School.Test",
      password: "Password123!",
      confirmPassword: "Password123!",
    },
  }));
  assert.equal(regRes.status, 202);
  assert.equal(regRes.body.pendingVerification, true);
  assert.equal(regRes.cookieValues.get("user_session"), undefined);
  assert.equal(await h.root.userAccount.findUnique({ where: { email: "newmember@school.test" } }), null);

  // Cannot log in before verifying email.
  const preVerifyLogin = await h.emailLoginRoute.POST(makeReq({
    body: { email: "newmember@school.test", password: "Password123!" },
  }));
  assert.equal(preVerifyLogin.status, 401);

  // Verify PendingRegistration stores only hashed token and bcrypt password hash.
  const verifyToken = new URL(regRes.body.verificationUrl).searchParams.get("token");
  const pendingRow = await h.root.pendingRegistration.findUnique({
    where: { tokenHash: createHash("sha256").update(verifyToken).digest("hex") },
  });
  assert.ok(pendingRow);
  assert.notEqual(pendingRow.passwordHash, "Password123!");
  assert.equal(await bcrypt.compare("Password123!", pendingRow.passwordHash), true);

  // 2. Concurrent verify-email succeeds exactly once (200) and rejects the second (409).
  const [v1, v2] = await Promise.all([
    h.verifyEmailRoute.POST(makeReq({ body: { token: verifyToken } })),
    h.verifyEmailRoute.POST(makeReq({ body: { token: verifyToken } })),
  ]);
  assert.deepEqual([v1.status, v2.status].sort((a, b) => a - b), [200, 409]);
  const verifiedRes = v1.status === 200 ? v1 : v2;
  const sessionToken = verifiedRes.cookieValues.get("user_session").value;
  assert.equal(sessionToken.length, 43);

  // Reuse of one-time token is rejected with 409.
  assert.equal((await h.verifyEmailRoute.POST(makeReq({ body: { token: verifyToken } }))).status, 409);

  // Expired verification token is rejected with 410.
  const regExp = await h.registerRoute.POST(makeReq({
    peerIp: "10.0.0.99",
    body: { email: "expired@school.test", password: "Password123!", confirmPassword: "Password123!" },
  }));
  const expToken = new URL(regExp.body.verificationUrl).searchParams.get("token");
  await h.root.pendingRegistration.update({
    where: { tokenHash: createHash("sha256").update(expToken).digest("hex") },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.equal((await h.verifyEmailRoute.POST(makeReq({ body: { token: expToken } }))).status, 410);

  // 3. Verified password account can accept a workspace invitation matching its email!
  const ownerSess = await h.auth.createUserSession(10, makeReq({ method: "GET" }), 2);
  const invRes = await h.invitationsRoute.POST(
    makeReq({ userToken: ownerSess.token, body: { email: "newmember@school.test", role: "EDITOR" } }),
    { params: { id: "2" } },
  );
  assert.equal(invRes.status, 201);
  const invToken = new URL(invRes.body.inviteUrl).searchParams.get("token");

  const acceptRes = await h.acceptRoute.POST(makeReq({
    userToken: sessionToken,
    body: { token: invToken },
  }));
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.body.workspaceId, 2);
  assert.equal(acceptRes.body.role, "EDITOR");

  // 4. Verified account can create own workspace, logout, and log back in with email & password.
  const createWs = await h.workspacesRoute.POST(makeReq({
    userToken: sessionToken,
    body: { action: "create", name: "ชุดงานของฉัน" },
  }));
  assert.equal(createWs.status, 201);
  const ownWsId = createWs.body.id;

  // Still cannot open legacy workspace (id=1).
  assert.equal((await h.workspacesRoute.POST(makeReq({
    userToken: sessionToken,
    body: { action: "select", id: 1 },
  }))).status, 404);

  const logoutRes = await h.logoutRoute.POST(makeReq({ userToken: sessionToken }));
  assert.equal(logoutRes.status, 200);
  assert.equal(await h.auth.readUserSession(makeReq({ userToken: sessionToken })), null);

  assert.equal((await h.emailLoginRoute.POST(makeReq({
    body: { email: "newmember@school.test", password: "WrongPassword!" },
  }))).status, 401);

  const okLogin = await h.emailLoginRoute.POST(makeReq({
    body: { email: "newmember@school.test", password: "Password123!" },
  }));
  assert.equal(okLogin.status, 200);
  const loginToken = okLogin.cookieValues.get("user_session").value;
  const listRes = await h.workspacesRoute.GET(makeReq({ method: "GET", userToken: loginToken }));
  assert.equal(listRes.status, 200);
  assert.deepEqual(listRes.body.workspaces.map(w => w.id), [2, ownWsId]);
});

test("unverified pending registration does NOT block real Google owner and never auto-links Google with password accounts", async t => {
  const h = await setupHarness(t);

  // Squatter starts pending registration for victim@school.test without verifying email.
  const squatterReg = await h.registerRoute.POST(makeReq({
    body: { email: "victim@school.test", password: "SquatterPassword1!", confirmPassword: "SquatterPassword1!" },
  }));
  assert.equal(squatterReg.status, 202);
  const squatterToken = new URL(squatterReg.body.verificationUrl).searchParams.get("token");

  // Real owner signs in via Google (email_verified=true) -> SUCCEEDS and is NOT blocked by pending registration!
  const gStart = await h.googleStartRoute.GET(makeReq({ method: "GET", url: "https://timetable.example/api/auth/google/start" }));
  const gFlowRaw = gStart.cookieValues.get("google_oidc_flow").value;
  const gFlow = h.googleOidc.decodeOidcFlowCookie(gFlowRaw);
  h.setGoogleIdToken({ nonce: gFlow.nonce, sub: "sub-real-victim", email: "victim@school.test" });
  const gCb = await h.googleCallbackRoute.GET(makeReq({
    method: "GET",
    url: `https://timetable.example/api/auth/google/callback?code=c&state=${encodeURIComponent(gFlow.state)}`,
    cookies: { google_oidc_flow: gFlowRaw },
  }));
  assert.equal(gCb.status, 302);
  const realAccount = await h.root.userAccount.findUnique({ where: { email: "victim@school.test" } });
  assert.equal(realAccount.googleSubject, "sub-real-victim");
  assert.equal(realAccount.passwordHash, null);

  // If squatter later tries to verify the old pending token -> rejected (409), never auto-links password to Google account.
  const lateVerify = await h.verifyEmailRoute.POST(makeReq({ body: { token: squatterToken } }));
  assert.equal(lateVerify.status, 409);
  const afterLate = await h.root.userAccount.findUnique({ where: { email: "victim@school.test" } });
  assert.equal(afterLate.googleSubject, "sub-real-victim");
  assert.equal(afterLate.passwordHash, null);

  // Conversely: once a password account IS verified, Google login with the same email is rejected (409, no auto-link).
  const pwReg = await h.registerRoute.POST(makeReq({
    peerIp: "10.0.0.20",
    body: { email: "verified-pw@school.test", password: "Password123!", confirmPassword: "Password123!" },
  }));
  const pwToken = new URL(pwReg.body.verificationUrl).searchParams.get("token");
  assert.equal((await h.verifyEmailRoute.POST(makeReq({ peerIp: "10.0.0.20", body: { token: pwToken } }))).status, 200);

  const gStart2 = await h.googleStartRoute.GET(makeReq({ method: "GET", url: "https://timetable.example/api/auth/google/start" }));
  const gFlow2Raw = gStart2.cookieValues.get("google_oidc_flow").value;
  const gFlow2 = h.googleOidc.decodeOidcFlowCookie(gFlow2Raw);
  h.setGoogleIdToken({ nonce: gFlow2.nonce, sub: "sub-pw-conflict", email: "verified-pw@school.test" });
  const gCb2 = await h.googleCallbackRoute.GET(makeReq({
    method: "GET",
    url: `https://timetable.example/api/auth/google/callback?code=c2&state=${encodeURIComponent(gFlow2.state)}`,
    cookies: { google_oidc_flow: gFlow2Raw },
  }));
  assert.equal(gCb2.status, 409);

  // Production mode must NOT expose verificationUrl in HTTP response.
  process.env.NODE_ENV = "production";
  const prodReg = await h.registerRoute.POST(makeReq({
    peerIp: "10.0.0.30",
    body: { email: "prod-user@school.test", password: "Password123!", confirmPassword: "Password123!" },
  }));
  assert.equal(prodReg.status, 202);
  assert.equal(prodReg.body.verificationUrl, undefined);
});

test("rate limiting ignores spoofed proxy headers unless behind trusted proxy, and concurrency limit rejects before bcrypt", async t => {
  // 1. Without TRUSTED_PROXY_IPS: spoofing X-Forwarded-For cannot bypass IP rate limit.
  {
    const h = await setupHarness(t, { trustedProxyIps: "" });
    const k1 = h.rateLimit.getClientRateLimitKey(makeReq({ peerIp: "203.0.113.5", forwardedFor: "1.1.1.1" }));
    const k2 = h.rateLimit.getClientRateLimitKey(makeReq({ peerIp: "203.0.113.5", forwardedFor: "2.2.2.2" }));
    assert.equal(k1, "direct:203.0.113.5");
    assert.equal(k2, "direct:203.0.113.5");
  }

  // 2. With TRUSTED_PROXY_IPS: untrusted peer is ignored; trusted peer walks right-to-left past trusted hops.
  {
    const h = await setupHarness(t, { trustedProxyIps: "10.0.0.1,10.0.0.2" });
    assert.equal(
      h.rateLimit.getClientRateLimitKey(makeReq({ peerIp: "203.0.113.5", forwardedFor: "198.51.100.7" })),
      "direct:203.0.113.5",
    );
    assert.equal(
      h.rateLimit.getClientRateLimitKey(
        makeReq({ peerIp: "10.0.0.2", forwardedFor: "198.51.100.99, 198.51.100.55, 10.0.0.1" }),
      ),
      "proxy:198.51.100.55",
    );
  }

  // 3. Concurrency limiter rejects excess parallel requests BEFORE calling bcrypt.hash / bcrypt.compare.
  let hashCalls = 0;
  let compareCalls = 0;
  let releaseHash;
  let releaseCompare;
  const mockBcrypt = {
    hash: async () => {
      hashCalls += 1;
      await new Promise(resolve => { releaseHash = resolve; });
      return "$2b$10$zYXwVuTsRqPoNmLkJiHgF.sGvDy4BXEEz0EnC7FVeyb7pW2EQueiO";
    },
    compare: async () => {
      compareCalls += 1;
      await new Promise(resolve => { releaseCompare = resolve; });
      return false;
    },
  };
  const h = await setupHarness(t, { maxConcurrentBcrypt: 1, bcryptImpl: mockBcrypt });

  const firstRegPromise = h.registerRoute.POST(makeReq({
    peerIp: "10.0.0.41",
    body: { email: "c1@school.test", password: "Password123!", confirmPassword: "Password123!" },
  }));
  // Wait a microtask/tick until first request enters mockBcrypt.hash
  while (!releaseHash) await new Promise(r => setTimeout(r, 5));
  assert.equal(hashCalls, 1);

  // Second concurrent register AND concurrent email-login are rejected immediately (429) BEFORE reaching bcrypt!
  const secondReg = await h.registerRoute.POST(makeReq({
    peerIp: "10.0.0.42",
    body: { email: "c2@school.test", password: "Password123!", confirmPassword: "Password123!" },
  }));
  assert.equal(secondReg.status, 429);
  assert.equal(secondReg.headers.get("retry-after"), "1");
  assert.equal(hashCalls, 1);

  const concurrentLogin = await h.emailLoginRoute.POST(makeReq({
    peerIp: "10.0.0.43",
    body: { email: "c1@school.test", password: "Password123!" },
  }));
  assert.equal(concurrentLogin.status, 429);
  assert.equal(concurrentLogin.headers.get("retry-after"), "1");
  assert.equal(compareCalls, 0);

  // Release first hash; slot is freed and subsequent compare succeeds in entering bcrypt.
  releaseHash();
  assert.equal((await firstRegPromise).status, 202);
  assert.equal(h.rateLimit.getActiveBcryptJobsForTest(), 0);

  const loginAfterRelease = h.emailLoginRoute.POST(makeReq({
    peerIp: "10.0.0.44",
    body: { email: "c1@school.test", password: "Password123!" },
  }));
  while (!releaseCompare) await new Promise(r => setTimeout(r, 5));
  assert.equal(compareCalls, 1);
  releaseCompare();
  assert.equal((await loginAfterRelease).status, 401);
  assert.equal(h.rateLimit.getActiveBcryptJobsForTest(), 0);
});
