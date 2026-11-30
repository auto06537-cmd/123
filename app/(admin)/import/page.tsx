"use client";
import { workspaceFetch } from "@/lib/workspace-fetch";
import Link from "next/link";
import { useState, useRef } from "react";
import * as XLSX from "xlsx";
import AdminWorkflowSteps from "@/components/AdminWorkflowSteps";

import { type ImportPreview, type ImportType } from "@/lib/excel-import-contract";
import { readImportWorkbook } from "@/lib/excel-workbook";

interface Template {
  type: ImportType;
  label: string;
  icon: string;
  columns: string[];
  example: Record<string, string>[];
  notes: string[];
}

const TEMPLATES: Template[] = [
  {
    type: "subjects",
    label: "รายวิชา",
    icon: "📚",
    columns: ["code", "name", "periodsPerWeek", "isCommon", "eligibleYears"],
    example: [
      { code: "20000-1101", name: "ภาษาไทยพื้นฐาน", periodsPerWeek: "2", isCommon: "สามัญ" },
      { code: "21901-2007", name: "เทคโนโลยีระบบสมองกล", periodsPerWeek: "3", isCommon: "แผนก", eligibleYears: "2,3" },
    ],
    notes: ["isCommon ใส่ สามัญ หรือ แผนก", "eligibleYears ระบุ 1,2,3 ตามชั้นปีที่เปิดให้เรียน เว้นว่างเพื่อคงค่าเดิมหรือเปิดทุกชั้นสำหรับวิชาใหม่"],
  },
  {
    type: "classgroups",
    label: "ห้องนักเรียน",
    icon: "👥",
    columns: ["name", "year", "pairKey", "maxEndPeriod"],
    example: [
      { name: "1ชทส1", year: "1", pairKey: "1A", maxEndPeriod: "8" },
      { name: "1ชทส2", year: "1", pairKey: "1A", maxEndPeriod: "8" },
      { name: "2ชทส1", year: "2", pairKey: "2A", maxEndPeriod: "8" },
    ],
    notes: ["pairKey คู่เดียวกัน = เรียนวิชาสามัญพร้อมกัน", "maxEndPeriod ปล่อยว่างได้ถ้าไม่จำกัด"],
  },
  {
    type: "requirements",
    label: "วิชาที่กลุ่มต้องเรียน",
    icon: "📋",
    columns: ["groupName", "subjectCode", "periodsPerWeek"],
    example: [
      { groupName: "1ชทส1", subjectCode: "20000-1101", periodsPerWeek: "2" },
    ],
    notes: [
      "เพิ่มกลุ่มและวิชาก่อนนำเข้า ใช้ชื่อกลุ่มและรหัสวิชาตรงกับในระบบ",
      "กลุ่มที่ระบุรายวิชาครั้งแรกจะจัดเฉพาะรายการที่กำหนด ให้ใส่ทุกวิชาที่ต้องเรียน",
      "นำเข้าเพื่อเพิ่มหรือแก้จำนวนคาบ หากต้องการลบรายการให้ใช้หน้าห้องนักเรียน",
    ],
  },
  {
    type: "rooms",
    label: "ห้องเรียน",
    icon: "🚪",
    columns: ["name", "capacity"],
    example: [
      { name: "ห้อง 101", capacity: "40" },
      { name: "Lab คอม 1", capacity: "30" },
    ],
    notes: ["capacity คือจำนวนที่นั่ง (ไม่บังคับ ค่าเริ่มต้น 40)"],
  },
  {
    type: "teachers",
    label: "ครูผู้สอน",
    icon: "🧑‍🏫",
    columns: ["code", "name", "maxPeriodsPerDay", "subjectCodes"],
    example: [
      { code: "T001", name: "นายสมชาย ใจดี", maxPeriodsPerDay: "4", subjectCodes: "20000-1101,20000-1201" },
      { code: "T002", name: "นางสาววิภา รักงาน", maxPeriodsPerDay: "4", subjectCodes: "21901-2007" },
    ],
    notes: ["subjectCodes คั่นด้วย , (ต้องเพิ่มวิชาก่อน)", "maxPeriodsPerDay คาบสูงสุดต่อวัน"],
  },
];

type Workbook = Awaited<ReturnType<typeof readImportWorkbook>>;
const actionNames = { add: "เพิ่ม", update: "แก้ไข", unchanged: "คงเดิม" };

export default function ImportPage() {
  const [type, setType] = useState<ImportType>("subjects");
  const [ready, setReady] = useState<{ book: Workbook; preview: ImportPreview } | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  const template = TEMPLATES.find(item => item.type === type)!;

  function downloadTemplate() {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([template.columns, ...template.example.map(row => template.columns.map(column => row[column] ?? ""))]);
    sheet["!cols"] = template.columns.map(() => ({ wch: 25 }));
    XLSX.utils.book_append_sheet(workbook, sheet, "data");
    XLSX.writeFile(workbook, `template_${type}.xlsx`);
  }

  async function send(mode: "preview" | "confirm", book: Workbook, token?: string) {
    const response = await workspaceFetch("/api/import", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...book, type, mode, token }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "ดำเนินการนำเข้าไม่ได้");
    return result;
  }

  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      await action();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "ดำเนินการไม่ได้");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function clear() {
    setReady(null);
    setFileName("");
    if (input.current) input.current.value = "";
  }

  function pick(file: File) {
    void run(async () => {
      setReady(null);
      setFileName(file.name);
      const book = await readImportWorkbook(file);
      const preview: ImportPreview = await send("preview", book);
      setReady({ book, preview });
    });
  }

  function confirm() {
    if (!ready?.preview.token || ready.preview.issues.length) return;
    const { book, preview } = ready;
    void run(async () => {
      setReady(null);
      const result = await send("confirm", book, preview.token);
      clear();
      setMessage(`นำเข้าสำเร็จ · เพิ่ม ${result.added} · แก้ไข ${result.updated} · คงเดิม ${result.unchanged}`);
    });
  }

  const summaryCounts = ready
    ? ready.preview.changes.reduce(
        (acc, change) => {
          acc[change.action] += 1;
          return acc;
        },
        { add: 0, update: 0, unchanged: 0 },
      )
    : null;

  const actionBadges: Record<"add" | "update" | "unchanged", string> = {
    add: "bg-emerald-100 text-emerald-800",
    update: "bg-amber-100 text-amber-900",
    unchanged: "bg-slate-100 text-slate-600",
  };

  return (
    <div className="space-y-5">
      <AdminWorkflowSteps current="import" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">นำเข้าข้อมูล Excel</h1>
          <p className="mt-1 text-sm text-slate-600">
            เลือกประเภทข้อมูล อัปโหลดไฟล์เพื่อตรวจแถวผิดพลาดและดูผลที่จะบันทึกก่อนกดยืนยัน
          </p>
        </div>
        <Link
          href="/schedules"
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          ขั้นตอนถัดไป: จัดตารางเรียน →
        </Link>
      </div>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            <span>1. เลือกประเภทข้อมูลที่จะนำเข้า</span>
            <select
              value={type}
              disabled={busy}
              onChange={event => {
                setType(event.target.value as ImportType); clear(); setMessage("");
              }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            >
              {TEMPLATES.map(item => <option key={item.type} value={item.type}>{item.icon} {item.label}</option>)}
            </select>
          </label>
          <button
            type="button"
            onClick={downloadTemplate}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            ดาวน์โหลด Template Excel ({template.label})
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
          <p className="font-semibold text-slate-800">คอลัมน์ในเทมเพลต: {template.columns.join(", ")}</p>
          <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-slate-600">
            {template.notes.map(note => <li key={note}>{note}</li>)}
          </ul>
        </div>

        <label className="block rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-4 text-sm font-medium text-slate-800 transition-colors hover:border-indigo-400">
          <span>2. เลือกไฟล์เพื่อตรวจข้อมูล (.xlsx, .xls, .csv)</span>
          <input
            ref={input}
            type="file"
            accept=".xlsx,.xls,.csv"
            disabled={busy}
            className="mt-2.5 block w-full max-w-md text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-700"
            onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) pick(file); }}
          />
        </label>

        {fileName && (
          <p className="break-all text-xs text-slate-600">
            ไฟล์ที่เลือก: <span className="font-semibold text-slate-800">{fileName}</span>
          </p>
        )}
        {busy && <p role="status" className="text-sm font-medium text-indigo-700">กำลังตรวจข้อมูลในไฟล์…</p>}
      </div>

      {ready && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">ผลตรวจชีต {ready.book.sheet}</h2>
              <p className="text-xs text-slate-500">ตรวจสอบรายการเปลี่ยนแปลงด้านล่างก่อนกดยืนยันบันทึก</p>
            </div>
            {summaryCounts && (
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">เพิ่มใหม่ {summaryCounts.add}</span>
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-900">แก้ไข {summaryCounts.update}</span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">คงเดิม {summaryCounts.unchanged}</span>
                {ready.preview.issues.length > 0 && (
                  <span className="rounded-full bg-rose-100 px-2.5 py-1 text-rose-800">
                    ผิดพลาด {ready.preview.issues.length} รายการ
                  </span>
                )}
              </div>
            )}
          </div>

          {!!ready.preview.issues.length && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <p className="font-semibold">
                พบข้อผิดพลาด {ready.preview.issues.length} รายการ — ยังไม่สามารถยืนยันนำเข้าได้
              </p>
              <p className="mt-0.5 text-xs text-rose-800">
                กรุณาแก้ไขแถวที่มีปัญหาในไฟล์ Excel แล้วอัปโหลดใหม่อีกครั้ง
              </p>
              <ul className="mt-2.5 list-inside list-disc space-y-1 text-xs" aria-label="ข้อผิดพลาด">
                {ready.preview.issues.map((issue, index) => (
                  <li key={index}>
                    <span className="font-semibold">แถว {issue.row}</span>
                    {issue.column ? ` · คอลัมน์ ${issue.column}` : ""} · {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!!ready.preview.changes.length && (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[38rem] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-700">
                  <tr>
                    {["แถว", "คีย์ข้อมูล", "ผลที่จะบันทึก", "ข้อมูลเดิม", "ข้อมูลใหม่"].map(header => (
                      <th key={header} className="px-3 py-2.5">{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {ready.preview.changes.map(change => (
                    <tr key={change.row} className="align-top">
                      <td className="px-3 py-2.5 font-medium text-slate-700">{change.row}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{change.key}</td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${actionBadges[change.action]}`}>
                          {actionNames[change.action]}
                        </span>
                      </td>
                      {[change.before, change.after].map((values, index) => (
                        <td key={index} className="px-3 py-2.5 text-xs text-slate-700">
                          {values
                            ? Object.entries(values)
                                .filter(([column]) => column !== "classGroupId" && column !== "subjectId")
                                .map(([column, value]) => <div key={column}><span className="text-slate-500">{column}:</span> {value || "—"}</div>)
                            : "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={clear}
              disabled={busy}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={busy || !ready.preview.token || !!ready.preview.issues.length}
              className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-40"
            >
              ยืนยันนำเข้า
            </button>
          </div>
        </section>
      )}

      {message && (
        <div
          role={failed ? "alert" : "status"}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            failed
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          <span className="font-medium">{message}</span>
          {!failed && (
            <Link href="/schedules" className="text-xs font-semibold text-emerald-900 underline">
              ไปขั้นถัดไป: จัดตารางเรียน →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}