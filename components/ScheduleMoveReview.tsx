"use client";

import { useEffect, useRef, useState } from "react";

export const scheduleDays = ["", "จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์"];
export type MoveSlot = { dayOfWeek: number; periodId: number; roomId: number };

type Props = {
  subject: string;
  groups: string[];
  teacher?: string;
  from: MoveSlot;
  initialTarget: MoveSlot;
  periods: { id: number; periodNo: number; startTime: string; endTime: string }[];
  rooms: { id: number; name: string }[];
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (target: MoveSlot) => void;
};

export default function ScheduleMoveReview({
  subject, groups, teacher, from, initialTarget, periods, rooms, busy, error, onCancel, onConfirm,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState(initialTarget);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  function describe(slot: MoveSlot) {
    const period = periods.find(item => item.id === slot.periodId);
    const room = rooms.find(item => item.id === slot.roomId);
    return "วัน" + scheduleDays[slot.dayOfWeek] + (period ? " · คาบ " + period.periodNo + " · " + period.startTime + "–" + period.endTime : "")
      + (room ? " · ห้อง " + room.name : "");
  }

  const unchanged = from.dayOfWeek === target.dayOfWeek && from.periodId === target.periodId && from.roomId === target.roomId;
  const selectClass = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-60";

  return (
    <dialog ref={dialog} aria-labelledby="move-title" onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl bg-white p-5 text-gray-900 shadow-xl backdrop:bg-black/40">
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (!busy && !unchanged) onConfirm(target); }}>
        <div>
          <h2 id="move-title" className="text-lg font-semibold">ตรวจผลก่อนย้ายคาบ</h2>
          <p className="mt-1 text-sm font-medium">{subject}</p>
          {groups.length > 0 && <p className="text-sm text-gray-600">กลุ่มเรียน {groups.join(", ")}</p>}
          {teacher && <p className="text-sm text-gray-600">ครูผู้สอน {teacher}</p>}
        </div>
        <dl className="space-y-2 rounded-lg bg-gray-50 p-3 text-sm">
          <div><dt className="font-medium">คาบเดิม</dt><dd>{describe(from)}</dd></div>
          <div><dt className="font-medium">คาบปลายทาง</dt><dd>{describe(target)}</dd></div>
        </dl>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-3">
          <legend className="sr-only">ปรับคาบปลายทาง</legend>
          <label className="space-y-1 text-sm">
            <span>วันปลายทาง</span>
            <select className={selectClass} value={target.dayOfWeek}
              onChange={event => setTarget({ ...target, dayOfWeek: Number(event.target.value) })}>
              {[1, 2, 3, 4, 5].map(day => <option value={day} key={day}>วัน{scheduleDays[day]}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>คาบปลายทาง</span>
            <select className={selectClass} value={target.periodId}
              onChange={event => setTarget({ ...target, periodId: Number(event.target.value) })}>
              {periods.map(period => <option value={period.id} key={period.id}>คาบ {period.periodNo} · {period.startTime}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>ห้องปลายทาง</span>
            <select className={selectClass} value={target.roomId}
              onChange={event => setTarget({ ...target, roomId: Number(event.target.value) })}>
              {rooms.map(room => <option value={room.id} key={room.id}>{room.name}</option>)}
            </select>
          </label>
        </fieldset>
        <p className="text-sm text-gray-600">ระบบจะตรวจตารางชนก่อนบันทึกการย้าย ฉบับเผยแพร่ยังอยู่เดิม</p>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm disabled:opacity-60">ยกเลิก</button>
          <button type="submit" disabled={busy || unchanged}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {busy ? "กำลังตรวจและบันทึก…" : "ยืนยันย้ายคาบ"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
