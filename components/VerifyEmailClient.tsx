"use client";

import Link from "next/link";
import { useState } from "react";

export default function VerifyEmailClient({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  async function confirmVerification() {
    if (busy || !token) return;
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (response.ok && result.ok === true) {
        setStatus({ ok: true, message: "ยืนยันอีเมลสำเร็จ กำลังพาไปยังหน้าชุดงาน…" });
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
      <h1 className="text-xl font-semibold text-gray-900">ยืนยันอีเมลเพื่อเปิดใช้งานบัญชี</h1>
      {!token ? (
        <p role="alert" className="text-sm text-red-700">
          ลิงก์ยืนยันอีเมลไม่ครบถ้วน กรุณาสมัครใหม่อีกครั้ง
        </p>
      ) : (
        <>
          <p className="text-sm text-gray-600">
            กดปุ่มด้านล่างเพื่อยืนยันว่าคุณเป็นเจ้าของอีเมลนี้ ลิงก์นี้ใช้ได้เพียงครั้งเดียวและมีเวลาจำกัด
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirmVerification()}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {busy ? "กำลังยืนยันอีเมล…" : "ยืนยันอีเมลและเข้าสู่ระบบ"}
          </button>
        </>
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
