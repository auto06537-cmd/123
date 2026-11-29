"use client";

import { useEffect, useState } from "react";
import PublicationEntriesTable, { type PublicationEntry } from "./PublicationEntriesTable";
import { workspaceFetch } from "@/lib/workspace-fetch";

type PublishedResponse = {
  published: boolean;
  version: { versionNo: number; publishedAt: string } | null;
  entries?: PublicationEntry[];
  schedules?: PublicationEntry[];
};

export default function PublishedTimetableClient({ teacherOnly }: { teacherOnly: boolean }) {
  const [state, setState] = useState<PublishedResponse | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const path = teacherOnly ? "/api/teacher/published-schedule" : "/api/published-timetable";
    void (async () => {
      try {
        const response = await workspaceFetch(path, { signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "ไม่สามารถอ่านฉบับเผยแพร่ได้");
        if (!controller.signal.aborted) setState(body);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "ไม่สามารถอ่านฉบับเผยแพร่ได้");
      }
    })();
    return () => controller.abort();
  }, [teacherOnly, attempt]);

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold text-gray-900">{teacherOnly ? "ตารางสอนของฉัน" : "ตารางฉบับเผยแพร่"}</h1>
      {error ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-red-700">{error}</p>
          <button type="button" className="text-sm font-medium text-indigo-700 underline" onClick={() => { setError(""); setAttempt(attempt + 1); }}>ลองอีกครั้ง</button>
        </div>
      ) : !state ? (
        <p role="status" className="text-sm text-gray-600">กำลังโหลดตาราง…</p>
      ) : !state.published || !state.version ? (
        <p role="status" className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700">ชุดงานนี้ยังไม่มีตารางเผยแพร่</p>
      ) : (
        <>
          <p className="text-sm text-gray-700">ฉบับที่ {state.version.versionNo} · เผยแพร่ {new Date(state.version.publishedAt).toLocaleString("th-TH")}</p>
          <PublicationEntriesTable entries={(teacherOnly ? state.schedules : state.entries) ?? []} empty={teacherOnly ? "ฉบับนี้ยังไม่มีคาบสอนของคุณ" : "ฉบับนี้ยังไม่มีคาบเรียน"} />
        </>
      )}
    </section>
  );
}
