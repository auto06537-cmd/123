"use client";

import { useEffect, useRef, useState } from "react";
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
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const downloadRequest = useRef<AbortController | null>(null);

  useEffect(() => () => { downloadRequest.current?.abort(); }, []);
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
    async function downloadExcel() {
    if (!state?.version || downloadRequest.current) return;
    const path = teacherOnly ? "/api/teacher/published-schedule/export" : "/api/published-timetable/export";
    const prefix = teacherOnly ? "teacher-schedule" : "published-timetable";
    const filename = prefix + "-v" + state.version.versionNo + ".xlsx";
    const controller = new AbortController();
    downloadRequest.current = controller;
    setDownloading(true);
    setDownloadError("");
    try {
      const response = await workspaceFetch(path, { signal: controller.signal });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "ดาวน์โหลดตารางไม่ได้ กรุณาลองใหม่");
      }
      if (!response.headers.get("content-disposition")?.includes('filename="' + filename + '"')) {
        throw new Error("ฉบับเผยแพร่เปลี่ยนแล้ว กรุณาโหลดตารางใหม่ก่อนดาวน์โหลด");
      }
      if (response.headers.get("content-type")?.split(";")[0] !== "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
        throw new Error("ระบบไม่ได้รับไฟล์ Excel กรุณาลองใหม่");
      }
      const file = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(file);
      const download = document.createElement("a");
      download.href = url;
      download.download = filename;
      document.body.append(download);
      download.click();
      download.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      if (!controller.signal.aborted) setDownloadError(cause instanceof Error ? cause.message : "ดาวน์โหลดตารางไม่ได้");
    } finally {
      if (downloadRequest.current === controller) downloadRequest.current = null;
      if (!controller.signal.aborted) setDownloading(false);
    }
  }

  function reloadTimetable() {
    setState(null);
    setError("");
    setDownloadError("");
    setAttempt(value => value + 1);
  }

  return () => controller.abort();
  }, [teacherOnly, attempt]);

  async function downloadExcel() {
    if (!state?.version || downloadRequest.current) return;
    const path = teacherOnly ? "/api/teacher/published-schedule/export" : "/api/published-timetable/export";
    const prefix = teacherOnly ? "teacher-schedule" : "published-timetable";
    const filename = prefix + "-v" + state.version.versionNo + ".xlsx";
    const controller = new AbortController();
    downloadRequest.current = controller;
    setDownloading(true);
    setDownloadError("");
    try {
      const response = await workspaceFetch(path, { signal: controller.signal });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "ดาวน์โหลดตารางไม่ได้ กรุณาลองใหม่");
      }
      if (!response.headers.get("content-disposition")?.includes('filename="' + filename + '"')) {
        throw new Error("ฉบับเผยแพร่เปลี่ยนแล้ว กรุณาโหลดตารางใหม่ก่อนดาวน์โหลด");
      }
      if (response.headers.get("content-type")?.split(";")[0] !== "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
        throw new Error("ระบบไม่ได้รับไฟล์ Excel กรุณาลองใหม่");
      }
      const file = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(file);
      const download = document.createElement("a");
      download.href = url;
      download.download = filename;
      document.body.append(download);
      download.click();
      download.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      if (!controller.signal.aborted) setDownloadError(cause instanceof Error ? cause.message : "ดาวน์โหลดตารางไม่ได้");
    } finally {
      if (downloadRequest.current === controller) downloadRequest.current = null;
      if (!controller.signal.aborted) setDownloading(false);
    }
  }

  function reloadTimetable() {
    setState(null);
    setError("");
    setDownloadError("");
    setAttempt(value => value + 1);
  }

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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-gray-700">ฉบับที่ {state.version.versionNo} · เผยแพร่ {new Date(state.version.publishedAt).toLocaleString("th-TH")}</p>
            <button type="button" disabled={downloading} onClick={() => void downloadExcel()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
              {downloading ? "กำลังเตรียมไฟล์…" : "ดาวน์โหลด Excel"}
            </button>
          </div>
          {downloadError && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              <p role="alert">{downloadError}</p>
              <button type="button" onClick={reloadTimetable} className="font-medium underline">โหลดตารางใหม่</button>
            </div>
          )}
          <PublicationEntriesTable entries={(teacherOnly ? state.schedules : state.entries) ?? []} empty={teacherOnly ? "ฉบับนี้ยังไม่มีคาบสอนของคุณ" : "ฉบับนี้ยังไม่มีคาบเรียน"} />
        </>
      )}
    </section>
  );
}
