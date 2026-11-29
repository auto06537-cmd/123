import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { getAppOrigin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  BcryptConcurrencyLimitError,
  checkRateLimit,
  getClientRateLimitKey,
  recordRateLimitAttempt,
  withBcryptConcurrencyLimit,
} from "@/lib/rate-limit";
import { readJsonBody, RequestBodyError } from "@/lib/request-json";
import { isObject } from "@/app/api/schedules/data";

export const dynamic = "force-dynamic";

const REGISTER_WINDOW_MS = 15 * 60 * 1000;
const REGISTER_MAX_PER_IP = 10;
const REGISTER_MAX_PER_EMAIL = 5;
const VERIFICATION_TTL_MS = 30 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;

function reply(body: object, status: number, extraHeaders?: Record<string, string>) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...extraHeaders } });
}

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function shouldExposeDevVerificationLink() {
  return process.env.NODE_ENV !== "production" || process.env.AUTH_DEV_EXPOSE_VERIFICATION_LINK === "true";
}

export async function POST(req: NextRequest) {
  const origin = getAppOrigin();
  if (!origin) return reply({ error: "ระบบสมัครสมาชิกยังตั้งค่าไม่พร้อม" }, 503);
  if (req.headers.get("origin") !== origin.origin) {
    return reply({ error: "ไม่อนุญาตให้ส่งคำขอจากต้นทางนี้" }, 403);
  }

  const clientKey = getClientRateLimitKey(req);
  const ipLimit = checkRateLimit("register:ip", clientKey, {
    maxAttempts: REGISTER_MAX_PER_IP,
    windowMs: REGISTER_WINDOW_MS,
  });
  if (!ipLimit.allowed) {
    return reply(
      { error: "ส่งคำขอสมัครสมาชิกถี่เกินไป กรุณารอสักครู่แล้วลองใหม่" },
      429,
      { "Retry-After": String(ipLimit.retryAfterSeconds) },
    );
  }

  let body: unknown;
  try {
    body = await readJsonBody(req, 4096);
  } catch (error) {
    if (error instanceof RequestBodyError) return reply({ error: error.message }, error.status);
    return reply({ error: "ข้อมูลคำขอไม่ถูกต้อง" }, 400);
  }

  if (!isObject(body)) {
    return reply({ error: "กรุณากรอกข้อมูลสมัครสมาชิกให้ถูกต้อง" }, 400);
  }

  const email = normalizeEmail(body.email);
  if (!email) {
    return reply({ error: "กรุณากรอกอีเมลให้ถูกต้อง" }, 400);
  }

  const password = body.password;
  const confirmPassword = body.confirmPassword;
  if (
    typeof password !== "string" ||
    typeof confirmPassword !== "string" ||
    password.includes("\0") ||
    confirmPassword.includes("\0")
  ) {
    return reply({ error: "รูปแบบรหัสผ่านไม่ถูกต้อง" }, 400);
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return reply({ error: `รหัสผ่านต้องมีความยาวอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร` }, 400);
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return reply({ error: `รหัสผ่านต้องไม่เกิน ${MAX_PASSWORD_BYTES} ไบต์` }, 400);
  }
  if (password !== confirmPassword) {
    return reply({ error: "รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน" }, 400);
  }

  const rawDisplayName = body.displayName;
  if (rawDisplayName !== undefined && rawDisplayName !== null && typeof rawDisplayName !== "string") {
    return reply({ error: "ชื่อที่แสดงไม่ถูกต้อง" }, 400);
  }
  const displayName = typeof rawDisplayName === "string" && rawDisplayName.trim()
    ? rawDisplayName.trim().slice(0, 100)
    : null;

  const emailLimit = checkRateLimit("register:email", email, {
    maxAttempts: REGISTER_MAX_PER_EMAIL,
    windowMs: REGISTER_WINDOW_MS,
  });
  if (!emailLimit.allowed) {
    return reply(
      { error: "ส่งคำขอสมัครสมาชิกสำหรับอีเมลนี้ถี่เกินไป กรุณารอสักครู่แล้วลองใหม่" },
      429,
      { "Retry-After": String(emailLimit.retryAfterSeconds) },
    );
  }

  recordRateLimitAttempt("register:ip", clientKey, {
    maxAttempts: REGISTER_MAX_PER_IP,
    windowMs: REGISTER_WINDOW_MS,
  });
  recordRateLimitAttempt("register:email", email, {
    maxAttempts: REGISTER_MAX_PER_EMAIL,
    windowMs: REGISTER_WINDOW_MS,
  });

  try {
    // Reject if email is already verified in UserAccount (Google or verified password account; never auto-link).
    const existing = await prisma.userAccount.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      return reply({ error: "อีเมลนี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบด้วยวิธีเดิมหรือใช้อีเมลอื่น" }, 409);
    }

    const passwordHash = await withBcryptConcurrencyLimit(() => bcrypt.hash(password, 10));

    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + VERIFICATION_TTL_MS);

    // Store in PendingRegistration only; does NOT reserve email in UserAccount or block Google owners.
    await prisma.$transaction(async tx => {
      await tx.pendingRegistration.updateMany({
        where: { email, consumedAt: null },
        data: { consumedAt: now },
      });
      await tx.pendingRegistration.create({
        data: {
          email,
          passwordHash,
          displayName,
          tokenHash,
          expiresAt,
        },
      });
    });

    const verificationUrl = `${origin.origin}/verify-email?token=${encodeURIComponent(token)}`;
    return reply(
      {
        ok: true,
        pendingVerification: true,
        expiresInMinutes: Math.floor(VERIFICATION_TTL_MS / 60000),
        message: "บันทึกคำขอสมัครแล้ว กรุณายืนยันอีเมลผ่านลิงก์ใช้ครั้งเดียวก่อนเข้าใช้งาน",
        ...(shouldExposeDevVerificationLink() ? { verificationUrl } : {}),
      },
      202,
    );
  } catch (error) {
    if (error instanceof BcryptConcurrencyLimitError) {
      return reply(
        { error: "ระบบกำลังประมวลผลคำขอจำนวนมาก กรุณาลองใหม่อีกครั้งในอีกสักครู่" },
        429,
        { "Retry-After": "1" },
      );
    }
    return reply({ error: "ไม่สามารถสมัครบัญชีได้ในขณะนี้ กรุณาลองใหม่" }, 500);
  }
}
