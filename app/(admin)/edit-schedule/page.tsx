"use client";
import { workspaceFetch } from "@/lib/workspace-fetch";
import { Fragment, useEffect, useRef, useState } from "react";
import ScheduleMoveReview, { scheduleDays as DAYS, type MoveSlot } from "@/components/ScheduleMoveReview";

interface ClassGroup { id: number; name: string; year: number; }
interface Period { id: number; periodNo: number; startTime: string; endTime: string; isLunch: boolean; }
interface Room { id: number; name: string; }
interface Schedule {
  id: number; dayOfWeek: number; isLocked: boolean;
  subject: { name: string; code: string };
  room: { id: number; name: string };
  period: { id: number; periodNo: number };
  classGroup: { name: string };
  teacherId: number | null;
  groups: { classGroup: { name: string } }[];
}
interface Issue { type: "error" | "warning"; message: string; detail?: string; }

const PUBLICATION_BLOCKERS: Record<string, string> = {
  EMPTY_TIMETABLE: "ยังไม่มีคาบในตาราง",
  VALIDATION_ERRORS: "พบข้อผิดพลาดในตาราง",
  MISSING_PERIODS: "จำนวนคาบยังไม่ครบ",
};

const COLORS = [
  "bg-indigo-50 text-indigo-800 border-indigo-100",
  "bg-emerald-50 text-emerald-800 border-emerald-100",
  "bg-amber-50 text-amber-800 border-amber-100",
  "bg-rose-50 text-rose-800 border-rose-100",
  "bg-purple-50 text-purple-800 border-purple-100",
  "bg-cyan-50 text-cyan-800 border-cyan-100",
];

export default function EditSchedulePage() {
  const [groups, setGroups] = useState<ClassGroup[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<number | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [validating, setValidating] = useState(false);
  const [missingPeriods, setMissingPeriods] = useState<number | null>(null);
  const [validationError, setValidationError] = useState("");
  const [publicationCheck, setPublicationCheck] = useState<{ ready: boolean; blockers: string[] } | null>(null);
  const validationRun = useRef(0);
  const dragging = useRef<Schedule | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [scheduleError, setScheduleError] = useState("");
  const [loadedGroup, setLoadedGroup] = useState<number | null>(null);
  const [teachers, setTeachers] = useState<{ id: number; name: string }[]>([]);
  const [review, setReview] = useState<{ lesson: Schedule; target: MoveSlot } | null>(null);
  const [moveError, setMoveError] = useState("");
  const moving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [scheduleRefresh, setScheduleRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all(["classgroups", "periods", "rooms", "teachers"].map(async resource => {
      const response = await workspaceFetch("/api/" + resource, { signal: controller.signal });
      const list = await response.json();
      if (!response.ok || !Array.isArray(list)) throw new Error(list.error ?? "โหลดข้อมูลตารางไม่ได้");
      return list;
    })).then(([g, p, r, t]) => {
      if (controller.signal.aborted) return;
      setGroups(g);
      setPeriods(p);
      setRooms(r);
      setTeachers(t);
      setSelectedGroup(g[0]?.id ?? null);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "โหลดข้อมูลตารางไม่ได้");
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (selectedGroup === null) return;
    const controller = new AbortController();
    setScheduleError("");
    setLoadedGroup(null);
    void (async () => {
      try {
        const response = await workspaceFetch("/api/schedules?classGroupId=" + selectedGroup, { signal: controller.signal });
        const list = await response.json();
        if (!response.ok || !Array.isArray(list)) throw new Error(list.error ?? "โหลดตารางของกลุ่มนี้ไม่ได้");
        if (!controller.signal.aborted) {
          setSchedules(list);
          setLoadedGroup(selectedGroup);
        }
      } catch (cause) {
        if (!controller.signal.aborted) setScheduleError(cause instanceof Error ? cause.message : "โหลดตารางของกลุ่มนี้ไม่ได้");
      }
    })();
    return () => controller.abort();
  }, [selectedGroup, scheduleRefresh]);

  const clearValidation = () => {
    validationRun.current++;
    setIssues([]);
    setMissingPeriods(null);
    setPublicationCheck(null);
    setValidationError("");
    setValidating(false);
  };

  const validate = async (wholeWorkspace: boolean) => {
    clearValidation();
    const run = validationRun.current;
    setValidating(true);
    try {
      const res = await workspaceFetch(`/api/validate${!wholeWorkspace && selectedGroup ? `?classGroupId=${selectedGroup}` : ""}`);
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.issues) || !Number.isSafeInteger(data.missingPeriods)) {
        throw new Error("Invalid validation response");
      }
      if (run !== validationRun.current) return;
      if (wholeWorkspace) {
        const readiness = data.publicationReadiness;
        if (typeof readiness?.ready !== "boolean" || !Array.isArray(readiness.blockers)) {
          throw new Error("Invalid publication readiness response");
        }
        setPublicationCheck(readiness);
      }
      setIssues(data.issues);
      setMissingPeriods(data.missingPeriods);
    } catch {
      if (run === validationRun.current) setValidationError("ตรวจสอบตารางไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      if (run === validationRun.current) setValidating(false);
    }
  };

  const lessonSlot = (lesson: Schedule): MoveSlot => ({
    dayOfWeek: lesson.dayOfWeek, periodId: lesson.period.id, roomId: lesson.room.id,
  });

  function openReview(lesson: Schedule, target = lessonSlot(lesson)) {
    if (lesson.isLocked || moving.current) return;
    setMoveError("");
    setReview({ lesson, target });
  }

  function handleDrop(dayOfWeek: number, periodId: number) {
    const lesson = dragging.current;
    dragging.current = null;
    setDragOver(null);
    if (!lesson || (lesson.dayOfWeek === dayOfWeek && lesson.period.id === periodId)) return;
    openReview(lesson, { dayOfWeek, periodId, roomId: lesson.room.id });
  }

  async function confirmMove(target: MoveSlot) {
    if (!review || moving.current) return;
    moving.current = true;
    setBusy(true);
    setMoveError("");
    setMsg("");
    try {
      const response = await workspaceFetch("/api/schedules/" + review.lesson.id, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error ?? "ไม่สามารถย้ายคาบได้ในขณะนี้");
      }
      setReview(null);
      setLoadedGroup(null);
      setScheduleRefresh(value => value + 1);
      setMsg("✅ บันทึกการย้ายคาบในตารางที่กำลังแก้แล้ว");
      clearValidation();
    } catch (cause) {
      setMoveError(cause instanceof Error ? cause.message : "ไม่สามารถย้ายคาบได้ในขณะนี้");
    } finally {
      moving.current = false;
      setBusy(false);
    }
  }

  async function deleteSlot(id: number) {
    if (!window.confirm("ลบคาบนี้?")) return;
    setMsg("");
    try {
      const response = await workspaceFetch("/api/schedules/" + id, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error ?? "ไม่สามารถลบคาบนี้ได้");
      }
      setLoadedGroup(null);
      setScheduleRefresh(value => value + 1);
      setMsg("✅ ลบคาบแล้ว");
      clearValidation();
    } catch (cause) {
      setMsg("❌ " + (cause instanceof Error ? cause.message : "ไม่สามารถลบคาบนี้ได้"));
    }
  }

  const teachPeriods = periods.filter(p => !p.isLunch);
  const lunchPeriod = periods.find(p => p.isLunch);

  const subjectColorMap: Record<string, string> = {};
  let ci = 0;
  schedules.forEach(s => { if (!subjectColorMap[s.subject.name]) subjectColorMap[s.subject.name] = COLORS[ci++ % COLORS.length]; });

  const getCell = (day: number, periodId: number) =>
    loadedGroup === selectedGroup ? schedules.find(s => s.dayOfWeek === day && s.period.id === periodId) : undefined;

  return (
    <div>
      <div className="mb-6 flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">แก้ตารางด้วยมือ</h1>
          <p className="text-gray-500 text-sm mt-1">ลากคาบหรือเลือกย้าย/เปลี่ยนห้องเพื่อตรวจผลก่อนบันทึก</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => validate(false)} disabled={!selectedGroup || validating}
            className="px-4 py-2 bg-amber-500 text-white text-sm rounded-lg hover:bg-amber-600 disabled:opacity-40">
            ตรวจกลุ่มที่เลือก
          </button>
          <button onClick={() => validate(true)} disabled={validating}
            className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-40">
            ตรวจก่อนเผยแพร่ทั้งชุดงาน
          </button>
        </div>
      </div>

      {validating && <p role="status" className="mb-5 text-sm text-gray-700">กำลังตรวจตาราง...</p>}
      {publicationCheck && (
        <div role="status" className="mb-5 rounded-lg border border-gray-200 bg-white p-4 text-sm">
          <p className="font-medium text-gray-800">
            {publicationCheck.ready ? "ผลตรวจทั้งชุดงานผ่านเกณฑ์เบื้องต้น" : "ชุดงานยังไม่พร้อมเผยแพร่"}
          </p>
          {publicationCheck.blockers.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-gray-700">
              {publicationCheck.blockers.map(code => <li key={code}>{PUBLICATION_BLOCKERS[code] ?? "กรุณาดูรายละเอียดผลตรวจ"}</li>)}
            </ul>
          )}
        </div>
      )}

      {/* Validate results */}
      {issues.length > 0 && (
        <div className="mb-5 bg-white rounded-xl border border-gray-100 p-4">
          <div className="text-sm font-medium text-gray-800 mb-3">
            ผลการตรวจสอบ —
            <span className="text-red-600 ml-1">{issues.filter(i => i.type === "error").length} ข้อผิดพลาด</span>
            <span className="text-amber-600 ml-2">{issues.filter(i => i.type === "warning").length} คำเตือน</span>
          </div>
          <div className="space-y-2">
            {issues.map((issue, i) => (
              <div key={i} className={`flex items-start gap-2 px-3 py-2 rounded-lg text-sm ${
                issue.type === "error" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-800"
              }`}>
                <span>{issue.type === "error" ? "❌" : "⚠️"}</span>
                <div>
                  <div className="font-medium">{issue.message}</div>
                  {issue.detail && <div className="text-xs opacity-75 mt-0.5">{issue.detail}</div>}
                </div>
              </div>
            ))}
          </div>
          {issues.every(i => i.type !== "error") && missingPeriods === 0 && (
            <div className="mt-2 text-sm text-emerald-700">✅ ไม่มีข้อผิดพลาด มีแค่คำเตือนบางอย่าง</div>
          )}
        </div>
      )}
            {missingPeriods !== null && missingPeriods > 0 && (
        <p className="mb-5 text-sm font-medium text-amber-800">จำนวนคาบยังไม่ครบ · ขาดรวม {missingPeriods} คาบ</p>
      )}
      {!publicationCheck && missingPeriods === 0 && issues.length === 0 && (
        <p role="status" className="mb-5 text-sm text-emerald-700">ตรวจแล้ว คาบครบและไม่มีข้อผิดพลาด</p>
      )}
      {validationError && <p role="alert" className="mb-5 text-sm text-red-700">{validationError}</p>}
      {missingPeriods === null && !validationError && !validating && (
        <div className="mb-5 text-xs text-gray-400">เลือกตรวจเฉพาะกลุ่ม หรือตรวจความพร้อมทั้งชุดงาน</div>
      )}

      {/* Tabs */}
      <div className="mb-4">
        {[1,2,3].map(y => {
          const yGroups = groups.filter(g => g.year === y);
          if (yGroups.length === 0) return null;
          return (
            <div key={y} className="mb-2">
              <div className="text-xs text-gray-400 mb-1">ปวช.{y}</div>
              <div className="flex gap-2 flex-wrap">
                {yGroups.map(g => (
                  <button key={g.id} onClick={() => { dragging.current = null; setMsg(""); setSelectedGroup(g.id); clearValidation(); }}
                    className={`px-4 py-1.5 rounded-full text-sm border transition-colors ${
                      selectedGroup === g.id ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-gray-600 border-gray-200 hover:border-indigo-300"
                    }`}>
                    {g.name}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {msg && (
        <div role={msg.startsWith("✅") ? "status" : "alert"} className={`mb-4 px-4 py-2 rounded-lg border text-sm ${msg.startsWith("✅") ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-800"}`}>
          {msg}
        </div>
      )}

      {(error || scheduleError) && <p role="alert" className="mb-4 text-sm text-red-700">{error || scheduleError}</p>}
      {selectedGroup !== null && loadedGroup !== selectedGroup && !scheduleError && <p role="status" className="mb-4 text-sm text-gray-600">กำลังโหลดคาบเรียน…</p>}

      {/* ตาราง */}
      <div className="bg-white rounded-xl border border-gray-100 overflow-x-auto">
        <table className="w-full text-xs min-w-[760px]">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-100">
              <th className="px-3 py-3 text-left text-gray-500 font-medium w-20">วัน</th>
              {teachPeriods.map((period, idx) => (
                <Fragment key={period.id}>
                  {lunchPeriod && period.periodNo === 5 && idx > 0 && (
                    <th key="lunch" className="px-2 py-3 text-center text-amber-600 font-medium bg-amber-50 w-14">
                      พัก<br/><span className="font-normal text-[10px]">{lunchPeriod.startTime}</span>
                    </th>
                  )}
                  <th key={period.id} className="px-2 py-3 text-center text-gray-500 font-medium">
                    คาบ {period.periodNo}<br/>
                    <span className="font-normal text-[10px] text-gray-400">{period.startTime}</span>
                  </th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {[1,2,3,4,5].map(day => (
              <tr key={day} className="border-b border-gray-50">
                <td className="px-3 py-2 text-gray-700 font-medium bg-gray-50">{DAYS[day]}</td>
                {teachPeriods.map((period, idx) => {
                  const cell = getCell(day, period.id);
                  const dropKey = `${day}-${period.id}`;
                  const isOver = dragOver === dropKey;
                  return (
                    <Fragment key={period.id}>
                      {lunchPeriod && period.periodNo === 5 && idx > 0 && (
                        <td key="lunch" className="bg-amber-50/40" />
                      )}
                      <td data-day={day} data-period={period.id}
                        className={`px-1.5 py-1.5 transition-colors ${isOver ? "bg-indigo-50" : ""}`}
                        onDragOver={event => { if (dragging.current) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDragOver(dropKey); } }}
                        onDragLeave={() => setDragOver(null)}
                        onDrop={event => { if (dragging.current) { event.preventDefault(); handleDrop(day, period.id); } }}>
                        {cell ? (
                          <div
                            draggable={!cell.isLocked}
                            onDragStart={event => { if (cell.isLocked) { event.preventDefault(); return; } dragging.current = cell; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", String(cell.id)); }}
                            onDragEnd={() => { dragging.current = null; setDragOver(null); }}
                            className={`rounded-lg px-1.5 py-1.5 border text-center cursor-grab active:cursor-grabbing select-none ${
                              subjectColorMap[cell.subject.name]
                            } ${cell.isLocked ? "opacity-60 cursor-not-allowed" : ""}`}>
                            <div className="font-medium leading-tight text-[11px]">{cell.subject.name}</div>
                            <div className="text-[10px] opacity-70">{cell.room.name}</div>
                            {!cell.isLocked && (
                              <div className="flex justify-center gap-1.5 mt-1">
                                <button onClick={() => openReview(cell)}
                                  className="text-[10px] underline opacity-60 hover:opacity-100">ย้าย/เปลี่ยนห้อง</button>
                                <button onClick={() => deleteSlot(cell.id)}
                                  className="text-[10px] underline opacity-60 hover:opacity-100 text-red-600">ลบ</button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className={`h-12 rounded-lg border border-dashed transition-colors ${isOver ? "border-indigo-400 bg-indigo-50" : "border-gray-200 bg-gray-50"}`} />
                        )}
                      </td>
                    </Fragment>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {review && (
        <ScheduleMoveReview
          subject={review.lesson.subject.name}
          groups={[...new Set([review.lesson.classGroup.name, ...review.lesson.groups.map(group => group.classGroup.name)])]}
          teacher={teachers.find(teacher => teacher.id === review.lesson.teacherId)?.name}
          from={lessonSlot(review.lesson)}
          initialTarget={review.target}
          periods={teachPeriods}
          rooms={rooms}
          busy={busy}
          error={moveError}
          onCancel={() => setReview(null)}
          onConfirm={confirmMove}
        />
      )}
    </div>
  );
}
