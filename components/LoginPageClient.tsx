"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import DevelopmentPreview from "@/components/DevelopmentPreview";

type LoginMode = "email" | "admin";

export default function LoginPageClient({
  previewEnabled,
  googleEnabled = false,
  nextPath,
}: {
  previewEnabled: boolean;
  googleEnabled?: boolean;
  nextPath?: string;
}) {
  const [mode, setMode] = useState<LoginMode>("email");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ message: string; ok: boolean } | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  async function submitEmailLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const { email, password } = Object.fromEntries(new FormData(form));
    setPending(true);
    setStatus(null);
    try {
      const response = await fetch("/api/auth/email-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (response.ok && result.ok === true) {
        form.reset();
        window.location.replace(typeof result.redirectTo === "string" ? result.redirectTo : "/workspaces");
      } else {
        setStatus({
          ok: false,
          message: typeof result.error === "string" ? result.error : "ตรวจสอบการเข้าสู่ระบบไม่ได้ในขณะนี้",
        });
      }
    } catch {
      setStatus({ ok: false, message: "เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  async function submitAdminLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const { username, password } = Object.fromEntries(new FormData(form));
    setPending(true);
    setStatus(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const result = await response.json();
      if (response.ok && result.ok === true) {
        form.reset();
        window.location.replace("/");
      } else {
        setStatus({
          ok: false,
          message: typeof result.error === "string" ? result.error : "ตรวจสอบการเข้าสู่ระบบไม่ได้ในขณะนี้",
        });
      }
    } catch {
      setStatus({ ok: false, message: "เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  if (showPreview && previewEnabled) {
    return <DevelopmentPreview onExit={() => setShowPreview(false)} />;
  }

  return (
    <section className="mx-auto mt-12 w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-xl font-semibold text-gray-900">เข้าสู่ระบบ</h1>

      <div className="mt-4 grid grid-cols-2 rounded-lg bg-gray-100 p-1 text-sm" role="tablist" aria-label="ประเภทการเข้าสู่ระบบ">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "email"}
          onClick={() => { setMode("email"); setStatus(null); }}
          className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
            mode === "email" ? "bg-white text-indigo-700 shadow-sm" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          อีเมล / Google
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "admin"}
          onClick={() => { setMode("admin"); setStatus(null); }}
          className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
            mode === "admin" ? "bg-white text-indigo-700 shadow-sm" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          ผู้ดูแลระบบเดิม
        </button>
      </div>

      {mode === "email" ? (
        <>
          <form method="post" onSubmit={submitEmailLogin} className="mt-5 space-y-4" aria-busy={pending}>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">อีเมล</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={255}
                disabled={pending}
                placeholder="name@school.ac.th"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-gray-50"
              />
            </div>
            <div>
              <label htmlFor="email-password" className="block text-sm font-medium text-gray-700">รหัสผ่าน</label>
              <input
                id="email-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={72}
                disabled={pending}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-gray-50"
              />
            </div>
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {pending ? "กำลังตรวจสอบ…" : "เข้าสู่ระบบด้วยอีเมล"}
            </button>
            {status && (
              <p role={status.ok ? "status" : "alert"} className={status.ok ? "text-sm text-green-700" : "text-sm text-red-700"}>
                {status.message}
              </p>
            )}
          </form>

          <div className="mt-6 border-t border-gray-100 pt-5">
            <p className="mb-3 text-sm font-medium text-gray-700">เข้าสู่ระบบสำหรับสมาชิกและครูด้วย Google</p>
            {googleEnabled ? (
              <a
                href={nextPath ? `/api/auth/google/start?next=${encodeURIComponent(nextPath)}` : "/api/auth/google/start"}
                className="block w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-center text-sm font-medium text-gray-800 hover:bg-gray-50"
              >
                เข้าสู่ระบบด้วย Google
              </a>
            ) : (
              <p className="text-xs text-gray-500">
                Google Sign-In ยังไม่เปิดใช้งานในสภาพแวดล้อมนี้ (ต้องตั้งค่า GOOGLE_CLIENT_ID และ GOOGLE_CLIENT_SECRET)
              </p>
            )}
          </div>
        </>
      ) : (
        <form method="post" onSubmit={submitAdminLogin} className="mt-5 space-y-4" aria-busy={pending}>
          <div>
            <label htmlFor="username" className="block text-sm font-medium text-gray-700">ชื่อผู้ใช้ผู้ดูแลเดิม</label>
            <input
              id="username"
              name="username"
              autoComplete="username"
              required
              maxLength={128}
              disabled={pending}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-gray-50"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">รหัสผ่าน</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={72}
              disabled={pending}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-gray-50"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {pending ? "กำลังตรวจสอบ…" : "เข้าสู่ระบบผู้ดูแล"}
          </button>
          {status && (
            <p role={status.ok ? "status" : "alert"} className={status.ok ? "text-sm text-green-700" : "text-sm text-red-700"}>
              {status.message}
            </p>
          )}
        </form>
      )}

      <p className="mt-6 border-t border-gray-100 pt-4 text-center text-sm text-gray-600">
        ยังไม่มีบัญชี?{" "}
        <Link href="/register" className="font-medium text-indigo-600 hover:underline">
          สมัครบัญชีใหม่
        </Link>
      </p>

      {previewEnabled && (
        <div className="mt-5 border-t border-gray-100 pt-5">
          <p className="mb-3 text-sm text-gray-600">ต้องการดูหน้าจอระบบด้วยข้อมูลตัวอย่างหรือไม่</p>
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="w-full rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-medium text-indigo-800 hover:bg-indigo-100"
          >
            เข้าใช้งานโหมดตัวอย่าง (Bypass)
          </button>
          <p className="mt-2 text-xs text-gray-500">โหมดนี้แสดงข้อมูลจำลองเท่านั้น และไม่มีการบันทึกข้อมูล</p>
        </div>
      )}
    </section>
  );
}
