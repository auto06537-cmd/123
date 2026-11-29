"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function RegisterPageClient({
  googleEnabled = false,
  nextPath,
}: {
  googleEnabled?: boolean;
  nextPath?: string;
}) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ message: string; ok: boolean; verificationUrl?: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const displayName = String(formData.get("displayName") ?? "");
    const email = String(formData.get("email") ?? "");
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

    setPending(true);
    setStatus(null);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, email, password, confirmPassword }),
      });
      const result = await response.json();
      if (response.ok && result.ok === true) {
        form.reset();
        if (result.pendingVerification) {
          setStatus({
            ok: true,
            message:
              typeof result.message === "string"
                ? result.message
                : "บันทึกคำขอสมัครแล้ว กรุณายืนยันอีเมลผ่านลิงก์ใช้ครั้งเดียวก่อนเข้าใช้งาน",
            verificationUrl: typeof result.verificationUrl === "string" ? result.verificationUrl : undefined,
          });
        } else {
          setStatus({ ok: true, message: "สมัครบัญชีสำเร็จ กำลังพาไปยังหน้าชุดงาน…" });
          window.location.replace(typeof result.redirectTo === "string" ? result.redirectTo : "/workspaces");
        }
      } else {
        setStatus({
          ok: false,
          message: typeof result.error === "string" ? result.error : "ไม่สามารถสมัครบัญชีได้ในขณะนี้",
        });
      }
    } catch {
      setStatus({ ok: false, message: "เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  const googleHref = nextPath
    ? `/api/auth/google/start?next=${encodeURIComponent(nextPath)}`
    : "/api/auth/google/start";

  return (
    <section className="mx-auto mt-12 w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-xl font-semibold text-gray-900">สมัครบัญชีใหม่</h1>
      <p className="mt-1 text-sm text-gray-600">
        สร้างบัญชีเพื่อเริ่มจัดการชุดงานจัดตารางเรียนของคุณ
      </p>

      <div className="mt-5">
        {googleEnabled ? (
          <a
            href={googleHref}
            className="block w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-center text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            สมัครด้วย Google
          </a>
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <p className="font-medium">การสมัครด้วย Google ยังไม่พร้อมใช้งานในสภาพแวดล้อมนี้</p>
            <p className="mt-1 text-amber-800">
              ผู้ดูแลระบบต้องตั้งค่า GOOGLE_CLIENT_ID และ GOOGLE_CLIENT_SECRET ก่อน คุณยังสามารถสมัครด้วยอีเมลและรหัสผ่านด้านล่างได้ตามปกติ
            </p>
          </div>
        )}
      </div>

      <div className="my-5 flex items-center gap-3 text-xs text-gray-400">
        <span className="h-px flex-1 bg-gray-200" />
        <span>หรือสมัครด้วยอีเมลและรหัสผ่าน</span>
        <span className="h-px flex-1 bg-gray-200" />
      </div>

      <form method="post" onSubmit={submit} className="space-y-4" aria-busy={pending}>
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
            disabled={pending}
            placeholder="เช่น อ.สมชาย"
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-gray-50"
          />
        </div>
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
          <label htmlFor="password" className="block text-sm font-medium text-gray-700">รหัสผ่าน</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
            disabled={pending}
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
            disabled={pending}
            placeholder="กรอกรหัสผ่านอีกครั้ง"
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-gray-50"
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {pending ? "กำลังสมัครบัญชี…" : "สมัครบัญชีด้วยอีเมล"}
        </button>
        {status && (
          <div className="space-y-2">
            <p role={status.ok ? "status" : "alert"} className={status.ok ? "text-sm text-green-700" : "text-sm text-red-700"}>
              {status.message}
            </p>
            {status.verificationUrl && (
              <p className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
                โหมดทดสอบภายในเครื่อง:{" "}
                <a href={status.verificationUrl} className="font-medium underline">
                  เปิดลิงก์ยืนยันอีเมล
                </a>
              </p>
            )}
          </div>
        )}
      </form>

      <p className="mt-6 border-t border-gray-100 pt-4 text-center text-sm text-gray-600">
        มีบัญชีอยู่แล้ว?{" "}
        <Link href="/login" className="font-medium text-indigo-600 hover:underline">
          เข้าสู่ระบบ
        </Link>
      </p>
    </section>
  );
}
