"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function VerifyEmailClient({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !token) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const displayName = String(formData.get("displayName") ?? "");
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

    if (password.length < 8) {
      setStatus({ ok: false, message: "รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร" });
      return;
    }
    if (password !== confirmPassword) {
      setStatus({ ok: false, message: "รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน" });
      return;
    }

    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, displayName, password, confirmPassword }),
      });
      const result = await response.json();
      if (response.ok && result.ok === true) {
        form.reset();
        setStatus({ ok: true, message: "ยืนยันอีเมลและตั้งรหัสผ่านสำเร็จ กำลังพาไปยังหน้าชุดงาน…" });
        window.location.replace(typeof result.redirectTo === "string" ? result.redirectTo : "/workspaces");
      } else {
        setStatus({
          ok: false,
          message: typeof result.error === "string" ? result.error : "ไม่สามารถยืนยันอีเมลได้ในขณะนี้",
        });
      }
    } catch {
      setStatus({ ok: false, message: "เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto mt-12 w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8 space-y-4">
      <h1 className="text-xl font-semibold text-gray-900">ยืนยันอีเมลและตั้งรหัสผ่าน</h1>
      {!token ? (
        <p role="alert" className="text-sm text-red-700">
          ลิงก์ยืนยันอีเมลไม่ครบถ้วน กรุณาขอรับลิงก์ใหม่จากหน้าสมัครบัญชี
        </p>
      ) : (
        <form method="post" onSubmit={submit} className="space-y-4" aria-busy={busy}>
          <p className="text-sm text-gray-600">
            ตั้งรหัสผ่านสำหรับบัญชีของคุณ ลิงก์นี้ใช้ได้เพียงครั้งเดียวและมีเวลาจำกัด
          </p>
          <div>
            <label htmlFor="displayName" className="block text-sm font-medium text-gray-700">
              ชื่อที่แสดง <span className="text-xs font-normal text-gray-400">(ไม่บังคับ)</span>
            </label>
            <input
              id="displayName"
              name="displayName"
              type="text"
              autoComplete="name"
              maxLength={100}
              disabled={busy}
              placeholder="เช่น อ.สมชาย"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-gray-50"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">รหัสผ่าน</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={72}
              disabled={busy}
              placeholder="อย่างน้อย 8 ตัวอักษร"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-gray-50"
            />
          </div>
          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700">ยืนยันรหัสผ่าน</label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={72}
              disabled={busy}
              placeholder="กรอกรหัสผ่านอีกครั้ง"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-gray-50"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {busy ? "กำลังยืนยันและเปิดใช้งานบัญชี…" : "ยืนยันอีเมลและตั้งรหัสผ่าน"}
          </button>
        </form>
      )}
      {status && (
        <p role={status.ok ? "status" : "alert"} className={status.ok ? "text-sm text-green-700" : "text-sm text-red-700"}>
          {status.message}
        </p>
      )}
      <p className="border-t border-gray-100 pt-4 text-center text-sm text-gray-600">
        <Link href="/login" className="font-medium text-indigo-600 hover:underline">
          กลับไปหน้าเข้าสู่ระบบ
        </Link>
      </p>
    </section>
  );
}
