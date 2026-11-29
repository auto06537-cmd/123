"use client";
import { workspaceFetch } from "@/lib/workspace-fetch";
import { useState, useRef } from "react";
import * as XLSX from "xlsx";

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

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-gray-800">นำเข้าข้อมูล</h1>
      <div className="space-y-3 rounded-xl border bg-white p-5">
        <label className="flex flex-wrap items-center gap-3 text-sm">ประเภทข้อมูล
          <select value={type} disabled={busy} onChange={event => {
            setType(event.target.value as ImportType); clear(); setMessage("");
          }} className="rounded border px-3 py-2">
            {TEMPLATES.map(item => <option key={item.type} value={item.type}>{item.label}</option>)}
          </select>
        </label>
        <button type="button" onClick={downloadTemplate} className="rounded bg-indigo-600 px-4 py-2 text-sm text-white">ดาวน์โหลด Template Excel</button>
        <p className="text-sm text-gray-600">คอลัมน์ในเทมเพลต: {template.columns.join(", ")}</p>
        <ul className="list-inside list-disc text-sm text-gray-600">{template.notes.map(note => <li key={note}>{note}</li>)}</ul>
        <label className="block text-sm">เลือกไฟล์เพื่อตรวจข้อมูล (.xlsx, .xls, .csv)
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" disabled={busy} className="mt-2 block max-w-full"
            onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) pick(file); }} />
        </label>
        {fileName && <p className="break-all text-sm text-gray-600">{fileName}</p>}
        {busy && <p role="status" className="text-sm text-gray-600">กำลังประมวลผล…</p>}
      </div>
      {ready && (
        <section className="space-y-4 rounded-xl border bg-white p-5">
          <h2 className="font-medium">ผลตรวจชีต {ready.book.sheet}</h2>
          {!!ready.preview.issues.length && (
            <ul className="space-y-1 text-sm text-red-700" aria-label="ข้อผิดพลาด">
              {ready.preview.issues.map((issue, index) => <li key={index}>แถว {issue.row} {issue.column ? `· ${issue.column}` : ""} · {issue.message}</li>)}
            </ul>
          )}
          {!!ready.preview.changes.length && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr>{["แถว", "คีย์", "การเปลี่ยนแปลง", "ก่อน", "หลัง"].map(header => <th key={header} className="p-2">{header}</th>)}</tr></thead>
                <tbody>{ready.preview.changes.map(change => (
                  <tr key={change.row} className="border-t align-top">
                    <td className="p-2">{change.row}</td>
                    <td className="p-2">{change.key}</td>
                    <td className="p-2">{actionNames[change.action]}</td>
                    {[change.before, change.after].map((values, index) => (
                      <td key={index} className="p-2">{values ? Object.entries(values).filter(([column]) => column !== "classGroupId" && column !== "subjectId").map(([column, value]) =>
                        <div key={column}>{column}: {value || "—"}</div>) : "—"}</td>
                    ))}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={clear} disabled={busy} className="rounded border px-4 py-2 text-sm">ยกเลิก</button>
            <button type="button" onClick={confirm} disabled={busy || !ready.preview.token || !!ready.preview.issues.length}
              className="rounded bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-40">ยืนยันนำเข้า</button>
          </div>
        </section>
      )}
      {message && <p role={failed ? "alert" : "status"} className={failed ? "text-sm text-red-700" : "text-sm text-emerald-700"}>{message}</p>}
    </div>
  );
}