"use client";
import { workspaceFetch } from "@/lib/workspace-fetch";
import { useEffect, useState } from "react";
import Link from "next/link";

interface Stats {
  subjects: number;
  rooms: number;
  classGroups: number;
  periods: number;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      workspaceFetch("/api/subjects", { signal: controller.signal }).then((r) => r.json()),
      workspaceFetch("/api/rooms", { signal: controller.signal }).then((r) => r.json()),
      workspaceFetch("/api/classgroups", { signal: controller.signal }).then((r) => r.json()),
      workspaceFetch("/api/periods", { signal: controller.signal }).then((r) => r.json()),
    ])
      .then(([subjects, rooms, classGroups, periods]) => {
        if (controller.signal.aborted) return;
        setStats({
          subjects: Array.isArray(subjects) ? subjects.length : 0,
          rooms: Array.isArray(rooms) ? rooms.length : 0,
          classGroups: Array.isArray(classGroups) ? classGroups.length : 0,
          periods: Array.isArray(periods) ? periods.filter((p: { isLunch: boolean }) => !p.isLunch).length : 0,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("โหลดข้อมูลภาพรวมไม่ได้ กรุณาลองรีเฟรชหน้าเว็บ");
      });
    return () => controller.abort();
  }, []);

  const cards = [
    { label: "รายวิชา", value: stats?.subjects ?? "—", icon: "📚", href: "/subjects", color: "bg-indigo-50 text-indigo-700" },
    { label: "ห้องเรียน", value: stats?.rooms ?? "—", icon: "🚪", href: "/rooms", color: "bg-emerald-50 text-emerald-700" },
    { label: "ห้องนักเรียน", value: stats?.classGroups ?? "—", icon: "👥", href: "/classgroups", color: "bg-amber-50 text-amber-800" },
    { label: "คาบเรียน/วัน", value: stats?.periods ?? "—", icon: "⏰", href: "/periods", color: "bg-rose-50 text-rose-700" },
  ];

  const mainSteps = [
    {
      step: "1",
      title: "นำเข้าข้อมูล Excel",
      desc: "อัปโหลดรายวิชา ห้องนักเรียน ครู และห้องเรียน พร้อมตรวจแถวผิดพลาดก่อนบันทึก",
      href: "/import",
      cta: "ไปที่หน้านำเข้า",
    },
    {
      step: "2",
      title: "จัดตารางเรียนอัตโนมัติ",
      desc: "สั่งจัดตารางรายห้องหรือทุกห้องพร้อมกัน และจับคู่วิชาสามัญอัตโนมัติ",
      href: "/schedules",
      cta: "ไปที่หน้าจัดตาราง",
    },
    {
      step: "3",
      title: "ตรวจและย้ายคาบ",
      desc: "ลากหรือกดปุ่มย้ายคาบ ดูผลกระทบและคาบชนก่อนกดยืนยัน",
      href: "/edit-schedule",
      cta: "ไปที่หน้าย้ายคาบ",
    },
    {
      step: "4",
      title: "เผยแพร่ตาราง",
      desc: "บันทึกร่าง เปรียบเทียบกับฉบับเดิม และเผยแพร่ให้ครูและผู้ตรวจดูใช้งาน",
      href: "/publications",
      cta: "ไปที่หน้าเผยแพร่",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ภาพรวมชุดงาน</h1>
          <p className="mt-1 text-sm text-slate-600">
            ตรวจสอบความพร้อมของข้อมูลพื้นฐานและทำตาม 4 ขั้นตอนหลักเพื่อเผยแพร่ตารางเรียน
          </p>
        </div>
        <Link
          href="/import"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
        >
          เริ่มนำเข้าข้อมูล Excel →
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <Link
            href={c.href}
            key={c.label}
            className="group rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-indigo-300 hover:shadow-sm"
          >
            <div className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg ${c.color} text-xl`}>
              {c.icon}
            </div>
            <div className="text-2xl font-bold text-slate-900">{c.value}</div>
            <div className="mt-0.5 text-sm font-medium text-slate-600 group-hover:text-indigo-700">{c.label}</div>
          </Link>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">ขั้นตอนหลักสำหรับผู้ดูแลตาราง</h2>
        <p className="mt-1 text-sm text-slate-600">กดเลือกขั้นตอนที่ต้องการเพื่อเริ่มดำเนินการต่อได้ทันที</p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {mainSteps.map((item) => (
            <li key={item.step} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                  {item.step}
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              </div>
              <div className="mt-3 pl-10">
                <Link href={item.href} className="text-xs font-semibold text-indigo-700 hover:underline">
                  {item.cta} →
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
