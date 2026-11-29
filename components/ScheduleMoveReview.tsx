"use client";

import { useEffect, useRef, useState } from "react";
import { workspaceFetch } from "@/lib/workspace-fetch";
import type { ReplanConflict, ReplanPlan, ReplanSlotSnapshot } from "@/lib/replan";

export const scheduleDays = ["", "จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์"];
export type MoveSlot = { dayOfWeek: number; periodId: number; roomId: number };

type Preview = {
  status: "READY" | "CONFLICT" | "BLOCKED";
  stateHash: string;
  source: { current: ReplanSlotSnapshot };
  conflicts: ReplanConflict[];
  directPlan: ReplanPlan | null;
  alternatives: ReplanPlan[];
};

type Props = {
  scheduleId: number;
  subject: string;
  groups: string[];
  teacher?: string;
  from: MoveSlot;
  initialTarget: MoveSlot;
  periods: { id: number; periodNo: number; startTime: string; endTime: string }[];
  rooms: { id: number; name: string }[];
  onCancel: () => void;
  onSaved: (draftNumber?: number) => void;
  onRefresh: () => void;
};

class ReplanRequestError extends Error {
  constructor(message: string, readonly status: number, readonly conflicts: ReplanConflict[] = []) { super(message); }
}

async function post<T>(action: "preview" | "confirm", payload: object, signal?: AbortSignal): Promise<T> {
  const response = await workspaceFetch("/api/schedules/replan/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ReplanRequestError(
    data.error ?? "ระบบย้ายคาบยังไม่พร้อม กรุณาลองใหม่",
    response.status,
    Array.isArray(data.conflicts) ? data.conflicts : [],
  );
  return data as T;
}

function slotLabel(slot: ReplanSlotSnapshot) {
  return slot.dayName + " · คาบ " + slot.periodNo + " · " + slot.startTime + "–" + slot.endTime + " · ห้อง " + slot.roomName;
}

export default function ScheduleMoveReview({
  scheduleId, subject, groups, teacher, from, initialTarget, periods, rooms, onCancel, onSaved, onRefresh,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const retry = useRef<{ selection: string; key: string } | null>(null);
  const [target, setTarget] = useState(initialTarget);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [planId, setPlanId] = useState("");
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [needsPreview, setNeedsPreview] = useState(false);
  const [error, setError] = useState("");
  const [conflicts, setConflicts] = useState<ReplanConflict[]>([]);
  const [revision, setRevision] = useState(0);
  const unchanged = from.dayOfWeek === target.dayOfWeek && from.periodId === target.periodId && from.roomId === target.roomId;

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (unchanged || needsPreview) return;
    const controller = new AbortController();
    setChecking(true);
    setPreview(null);
    setPlanId("");
    retry.current = null;
    void post<Preview>("preview", {
      scheduleId,
      targetDayOfWeek: target.dayOfWeek,
      targetPeriodId: target.periodId,
      targetRoomId: target.roomId,
    }, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setPreview(result);
      setPlanId(result.directPlan?.planId ?? "");
    }).catch(cause => {
      if (controller.signal.aborted) return;
      setError(cause instanceof Error ? cause.message : "ตรวจปลายทางไม่ได้ กรุณาลองใหม่");
      setChecking(false);
      setNeedsPreview(true);
    }).finally(() => {
      if (!controller.signal.aborted) setChecking(false);
    });
    return () => controller.abort();
  }, [scheduleId, target, unchanged, needsPreview, revision]);

  const plans = preview ? [...(preview.directPlan ? [preview.directPlan] : []), ...preview.alternatives] : [];
  const plan = plans.find(item => item.planId === planId);

  function changeTarget(next: MoveSlot) {
    setError("");
    setConflicts([]);
    setPreview(null);
    setPlanId("");
    setChecking(false);
    setNeedsPreview(false);
    setTarget(next);
  }

  function reloadPreview() {
    setError("");
    setConflicts([]);
    setPreview(null);
    setPlanId("");
    setNeedsPreview(false);
    setRevision(value => value + 1);
  }

  async function confirm() {
    if (!preview || !plan || checking || needsPreview || pending.current) return;
    pending.current = true;
    setSaving(true);
    setError("");
    setConflicts([]);
    try {
      const selection = preview.stateHash + ":" + plan.planId;
      if (retry.current?.selection !== selection) retry.current = { selection, key: crypto.randomUUID() };
      const result = await post<{ version?: { versionNo: number } }>("confirm", {
        expectedStateHash: preview.stateHash,
        moves: plan.moves,
        idempotencyKey: retry.current.key,
      });
      onSaved(result.version?.versionNo);
    } catch (cause) {
      if (cause instanceof ReplanRequestError && (cause.status === 409 || cause.status === 422)) {
        setPreview(null);
        setPlanId("");
        setNeedsPreview(true);
        setConflicts(cause.conflicts);
        onRefresh();
      }
      setError(cause instanceof Error ? cause.message : "บันทึกการย้ายไม่ได้ กรุณาลองใหม่");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function describe(slot: MoveSlot) {
    const period = periods.find(item => item.id === slot.periodId);
    const room = rooms.find(item => item.id === slot.roomId);
    return "วัน" + scheduleDays[slot.dayOfWeek] + (period ? " · คาบ " + period.periodNo + " · " + period.startTime + "–" + period.endTime : "")
      + (room ? " · ห้อง " + room.name : "");
  }

  const selectClass = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-60";
  const visibleConflicts = preview?.conflicts ?? conflicts;

  return (
    <dialog ref={dialog} aria-labelledby="move-title" onCancel={event => { event.preventDefault(); if (!saving) onCancel(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-xl bg-white p-5 text-gray-900 shadow-xl backdrop:bg-black/40">
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); void confirm(); }}>
        <div>
          <h2 id="move-title" className="text-lg font-semibold">ตรวจผลก่อนย้ายคาบ</h2>
          <p className="mt-1 text-sm font-medium">{subject}</p>
          {groups.length > 0 && <p className="text-sm text-gray-600">กลุ่มเรียน {groups.join(", ")}</p>}
          {teacher && <p className="text-sm text-gray-600">ครูผู้สอน {teacher}</p>}
        </div>
        <dl className="space-y-2 rounded-lg bg-gray-50 p-3 text-sm">
          <div><dt className="font-medium">คาบเดิม</dt><dd>{preview ? slotLabel(preview.source.current) : describe(from)}</dd></div>
          <div><dt className="font-medium">ปลายทางที่ขอ</dt><dd>{describe(target)}</dd></div>
        </dl>
        <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-3">
          <legend className="sr-only">ปรับคาบปลายทาง</legend>
          <label className="space-y-1 text-sm">
            <span>วันปลายทาง</span>
            <select className={selectClass} value={target.dayOfWeek} onChange={event => changeTarget({ ...target, dayOfWeek: Number(event.target.value) })}>
              {[1, 2, 3, 4, 5].map(day => <option value={day} key={day}>วัน{scheduleDays[day]}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>คาบปลายทาง</span>
            <select className={selectClass} value={target.periodId} onChange={event => changeTarget({ ...target, periodId: Number(event.target.value) })}>
              {periods.map(period => <option value={period.id} key={period.id}>คาบ {period.periodNo} · {period.startTime}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>ห้องปลายทาง</span>
            <select className={selectClass} value={target.roomId} onChange={event => changeTarget({ ...target, roomId: Number(event.target.value) })}>
              {rooms.map(room => <option value={room.id} key={room.id}>{room.name}</option>)}
            </select>
          </label>
        </fieldset>

        {checking && <p role="status" className="text-sm text-gray-600">กำลังตรวจปลายทาง…</p>}
        {preview?.status === "BLOCKED" && <p role="status" className="text-sm text-red-800">ไม่มีทางเลือกที่ผ่านเงื่อนไขสำหรับปลายทางนี้</p>}
        {visibleConflicts.length > 0 && (
          <ul aria-label="สาเหตุที่ปลายทางใช้ไม่ได้" className="list-disc space-y-1 rounded-lg bg-amber-50 py-3 pl-7 pr-3 text-sm text-amber-900">
            {visibleConflicts.map((conflict, index) => <li key={index}>{conflict.message}{conflict.detail ? " · " + conflict.detail : ""}</li>)}
          </ul>
        )}
        {plans.length > 0 && (
          <fieldset disabled={saving} className="space-y-2">
            <legend className="text-sm font-semibold">{preview?.status === "READY" ? "แผนย้ายคาบ" : "เลือกทางเลือกที่ผ่านเงื่อนไข"}</legend>
            {plans.map(item => (
              <label key={item.planId} className="flex items-start gap-2 rounded-lg border border-gray-200 p-2 text-sm">
                <input type="radio" className="mt-1" name="replan-choice" checked={item.planId === planId}
                  onChange={() => { setPlanId(item.planId); setError(""); }} />
                <span>{item.summary} · ขยับ {item.affectedSchedules.length} คาบ</span>
              </label>
            ))}
          </fieldset>
        )}
        {plan && (
          <div className="space-y-2 text-sm">
            <h3 className="font-semibold">คาบทั้งหมดที่จะเปลี่ยน</h3>
            <ul className="space-y-2">
              {plan.affectedSchedules.map(item => (
                <li key={item.scheduleId} className="rounded-lg border border-gray-200 p-2">
                  <p className="font-medium">{item.subjectName} · {item.groups.map(group => group.name).join(", ")}{item.teacherName ? " · " + item.teacherName : ""}</p>
                  <p>เดิม {slotLabel(item.before)}</p>
                  <p>ใหม่ {slotLabel(item.after)}</p>
                </li>
              ))}
            </ul>
            {plan.warnings.length > 0 && (
              <ul aria-label="คำเตือน" className="list-disc space-y-1 rounded-lg bg-amber-50 py-2 pl-7 pr-3 text-amber-900">
                {plan.warnings.map((warning, index) => <li key={index}>{warning.message}{warning.detail ? " · " + warning.detail : ""}</li>)}
              </ul>
            )}
          </div>
        )}
        <p className="text-sm text-gray-600">การย้ายจะบันทึกเป็นฉบับร่าง ฉบับเผยแพร่ยังอยู่เดิม</p>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {needsPreview && <button type="button" onClick={reloadPreview} disabled={saving} className="rounded-lg border border-indigo-300 px-4 py-2 text-sm text-indigo-800">ตรวจผลใหม่</button>}
          <button type="button" onClick={onCancel} disabled={saving} className="rounded-lg border border-gray-300 px-4 py-2 text-sm disabled:opacity-60">ยกเลิก</button>
          <button type="submit" disabled={saving || checking || needsPreview || !plan} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {saving ? "กำลังบันทึก…" : "ยืนยันย้ายคาบ"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
