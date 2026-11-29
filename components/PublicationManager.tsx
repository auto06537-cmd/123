"use client";

import { useEffect, useState } from "react";
import { workspaceFetch } from "@/lib/workspace-fetch";
import PublicationEntriesTable, { type PublicationEntry } from "./PublicationEntriesTable";

type Issue = { type?: "error" | "warning"; message: string; detail?: string };
type Version = {
  id: number;
  versionNo: number;
  contentHash: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  createdAt: string;
  publishedAt: string | null;
  restoredFromVersionId: number | null;
  changeSummary: string | null;
};
type Detail = { version: Version; entries: PublicationEntry[] };
type PublicationList = {
  activePublishedVersionId: number | null;
  currentEntryCount: number;
  validation: {
    errors: number;
    warnings: number;
    missingPeriods: number;
    issues: Issue[];
    publicationReadiness?: { ready: boolean };
  };
  versions: (Version & { entryCount: number; createdBy: { label: string } | null })[];
  auditEvents: {
    id: number;
    action: string;
    createdAt: string;
    targetVersionId: number | null;
    actorUser: { displayName: string | null; email: string } | null;
    actorAdmin: { username: string } | null;
  }[];
};
type MutationResult = { version?: Version; reconciliationWarnings?: string[] };

const labels = { DRAFT: "ฉบับร่าง", PUBLISHED: "ฉบับใช้งาน", ARCHIVED: "ประวัติ" };
const auditLabels: Record<string, string> = {
  VERSION_DRAFT_CREATED: "บันทึกร่าง",
  VERSION_PUBLISHED: "เผยแพร่",
  VERSION_RESTORED: "สร้างร่างย้อนกลับ",
};
const button = "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50";
const primary = "rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50";

class PublicationRequestError extends Error {
  constructor(message: string, readonly issues: Issue[] = [], readonly status = 0) {
    super(message);
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await workspaceFetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new PublicationRequestError(data.error ?? "ไม่สามารถดำเนินการได้", data.issues, response.status);
  return data;
}

function countDifferences(from: PublicationEntry[], to: PublicationEntry[]) {
  const identity = (entry: PublicationEntry) => JSON.stringify([
    entry.dayOfWeek, entry.periodNo, entry.startTime, entry.endTime,
    entry.subjectCode, entry.subjectName, entry.roomName, entry.teacherName,
    entry.groups.map(group => group.classGroupName).sort(),
  ]);
  const remaining = new Map<string, number>();
  for (const entry of from) {
    const key = identity(entry);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  let added = 0;
  for (const entry of to) {
    const key = identity(entry);
    const count = remaining.get(key) ?? 0;
    if (count === 0) added++;
    else remaining.set(key, count - 1);
  }
  return { added, removed: [...remaining.values()].reduce((a, b) => a + b, 0) };
}

export default function PublicationManager({ canPublish }: { canPublish: boolean }) {
  const [list, setList] = useState<PublicationList | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [active, setActive] = useState<Detail | null>(null);
  const [note, setNote] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<PublicationRequestError | null>(null);
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");
  const [reconciliation, setReconciliation] = useState<string[]>([]);
  const activeId = list?.activePublishedVersionId ?? null;

  useEffect(() => {
    const controller = new AbortController();
    void request<PublicationList>("/api/publications", { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        setList(data);
        setSelectedId(prior => data.versions.some(version => version.id === prior)
          ? prior
          : data.versions[0]?.id ?? null);
      })
      .catch(cause => {
        if (!controller.signal.aborted) setError(cause instanceof PublicationRequestError ? cause : new PublicationRequestError("โหลดข้อมูลฉบับตารางไม่ได้"));
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (selectedId === null) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const selected = request<Detail>("/api/publications/versions/" + selectedId, options);
    const baseline = activeId === null ? Promise.resolve(null) : activeId === selectedId
      ? selected : request<Detail>("/api/publications/versions/" + activeId, options);
    void Promise.all([selected, baseline]).then(([nextDetail, nextActive]) => {
      if (!controller.signal.aborted) {
        setDetail(nextDetail);
        setActive(nextActive);
      }
    }).catch(cause => {
      if (!controller.signal.aborted) setDetailError(cause instanceof Error ? cause.message : "อ่านรายละเอียดฉบับตารางไม่ได้");
    });
    return () => controller.abort();
  }, [selectedId, activeId, attempt]);

  function refresh() {
    setList(null);
    setDetail(null);
    setActive(null);
    setDetailError("");
    setAttempt(value => value + 1);
  }

  async function mutate(action: "drafts" | "publish" | "rollback", data: object, message: string) {
    if (pending || !list) return;
    setPending(true);
    setError(null);
    setNotice("");
    setReconciliation([]);
    try {
      const result = await request<MutationResult>("/api/publications/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      setNotice(message);
      setReconciliation(result.reconciliationWarnings ?? []);
      if (result.version) setSelectedId(result.version.id);
      if (action === "drafts") setNote("");
      refresh();
    } catch (cause) {
      setError(cause instanceof PublicationRequestError ? cause : new PublicationRequestError("ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่"));
    } finally {
      setPending(false);
    }
  }

  const version = detail?.version.id === selectedId ? detail.version : null;
  const comparison = version && detail && (!activeId || active?.version.id === activeId)
    ? countDifferences(active?.entries ?? [], detail.entries) : null;
  const format = (date: string) => new Date(date).toLocaleString("th-TH");
  const versionName = (id: number) => list?.versions.find(item => item.id === id)?.versionNo ?? id;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-gray-900">ฉบับตารางและการเผยแพร่</h1>
        <button type="button" className={button} disabled={pending} onClick={() => { setError(null); refresh(); }}>โหลดข้อมูลใหม่</button>
      </div>

      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          <p>{error.message}</p>
          {error.status === 409 && <p>กดโหลดข้อมูลใหม่แล้วตรวจฉบับอีกครั้งก่อนเผยแพร่</p>}
          {error.issues.length > 0 && <IssueList issues={error.issues} />}
        </div>
      )}
      {reconciliation.length > 0 && (
        <ul className="list-disc rounded-lg bg-amber-50 py-3 pl-8 pr-3 text-sm text-amber-900">
          {reconciliation.map(warning => <li key={warning}>{warning}</li>)}
        </ul>
      )}

      {!list ? !error && <p role="status" className="text-sm text-gray-600">กำลังโหลดประวัติฉบับ…</p> : (
        <>
          <div className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="font-semibold text-gray-900">ตารางที่กำลังแก้</h2>
            <p className="text-sm text-gray-700">
              {list.currentEntryCount} คาบ · {list.validation.errors} ข้อผิดพลาด · ขาด {list.validation.missingPeriods} คาบ · {list.validation.warnings} คำเตือน
            </p>
            {list.validation.issues.length > 0 && (
              <details className="text-sm text-gray-700">
                <summary className="cursor-pointer">ดูผลตรวจตารางปัจจุบัน</summary>
                <IssueList issues={list.validation.issues} />
              </details>
            )}
            <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void mutate("drafts", { changeSummary: note }, "บันทึกฉบับร่างแล้ว"); }}>
              <label className="grid gap-1 text-sm text-gray-700">
                บันทึกการเปลี่ยนแปลง
                <input className="rounded-lg border border-gray-300 px-3 py-2" value={note} maxLength={200} onChange={event => setNote(event.target.value)} />
              </label>
              <button type="submit" className={primary} disabled={pending}>บันทึกฉบับร่าง</button>
            </form>
          </div>

          <div className="space-y-3">
            <h2 className="font-semibold text-gray-900">ฉบับตารางทั้งหมด</h2>
            {list.versions.length === 0 ? <p className="text-sm text-gray-600">ยังไม่มีฉบับที่บันทึก</p> : (
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
                {list.versions.map(item => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <div className="text-sm">
                      <p>ฉบับที่ {item.versionNo} · {labels[item.status]} · {item.entryCount} คาบ</p>
                      <p className="text-xs text-gray-600">{format(item.createdAt)}{item.createdBy ? " · " + item.createdBy.label : ""}{item.changeSummary ? " · " + item.changeSummary : ""}</p>
                    </div>
                    <button type="button" aria-pressed={selectedId === item.id} className={button} disabled={pending}
                      onClick={() => { if (selectedId !== item.id) { setDetail(null); setDetailError(""); setSelectedId(item.id); } }}>
                      ดูฉบับที่ {item.versionNo}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {detailError && <p role="alert" className="text-sm text-red-700">{detailError}</p>}
          {selectedId !== null && !version && !detailError && <p role="status" className="text-sm text-gray-600">กำลังโหลดรายละเอียดฉบับ…</p>}
          {version && detail && (
            <div className="space-y-3">
              <h2 className="font-semibold text-gray-900">ฉบับที่ {version.versionNo} · {labels[version.status]}</h2>
              {version.restoredFromVersionId !== null && <p className="text-sm text-gray-600">ย้อนจากฉบับที่ {versionName(version.restoredFromVersionId)}</p>}
              {comparison && <p className="text-sm text-gray-700">
                {active ? "เทียบกับฉบับใช้งานที่ " + active.version.versionNo : "ยังไม่มีฉบับใช้งาน"} · เพิ่ม {comparison.added} คาบ · นำออก {comparison.removed} คาบ
              </p>}
              <PublicationEntriesTable entries={detail.entries} empty="ฉบับนี้ยังไม่มีคาบเรียน" />
              {active && active.version.id !== version.id && (
                <details className="space-y-2 text-sm text-gray-700">
                  <summary className="cursor-pointer">ดูตารางฉบับใช้งานเพื่อเปรียบเทียบ</summary>
                  <PublicationEntriesTable entries={active.entries} empty="ฉบับใช้งานยังไม่มีคาบเรียน" />
                </details>
              )}
              {version.status === "DRAFT" && canPublish && (
                <button type="button" className={primary} disabled={pending || !comparison || error?.status === 409}
                  onClick={() => {
                    if (window.confirm("เผยแพร่ฉบับที่ " + version.versionNo + " ให้ผู้ได้รับสิทธิ์เห็นหรือไม่?")) {
                      void mutate("publish", { versionId: version.id, expectedPublishedVersionId: activeId, expectedContentHash: version.contentHash }, "เผยแพร่ฉบับที่ " + version.versionNo + " แล้ว");
                    }
                  }}>
                  เผยแพร่ฉบับนี้
                </button>
              )}
              {version.status !== "DRAFT" && (
                <button type="button" className={button} disabled={pending}
                  onClick={() => void mutate("rollback", { sourceVersionId: version.id }, "สร้างฉบับร่างจากประวัติแล้ว ฉบับใช้งานยังอยู่เดิม")}>
                  คัดลอกเป็นร่างย้อนกลับ
                </button>
              )}
            </div>
          )}

          {list.auditEvents.length > 0 && (
            <details className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
              <summary className="cursor-pointer font-medium text-gray-900">ประวัติการเปลี่ยนแปลง</summary>
              <ul className="mt-2 divide-y divide-gray-100 text-gray-700">
                {list.auditEvents.map(event => <li key={event.id} className="py-2">
                  {auditLabels[event.action] ?? event.action}
                  {event.targetVersionId !== null ? " ฉบับที่ " + versionName(event.targetVersionId) : ""}
                  {" · " + format(event.createdAt)}
                  {" · " + (event.actorUser?.displayName || event.actorUser?.email || event.actorAdmin?.username || "ไม่ทราบผู้กระทำ")}
                </li>)}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function IssueList({ issues }: { issues: Issue[] }) {
  return (
    <ul className="mt-2 list-disc space-y-1 pl-5">
      {issues.map((issue, index) => <li key={index}>{issue.message}{issue.detail ? " · " + issue.detail : ""}</li>)}
    </ul>
  );
}
