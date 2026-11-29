import * as XLSX from "xlsx";

type ScheduleRow = {
  dayOfWeek: number;
  period: { id: number; periodNo: number };
  subject: { code: string; name: string };
  room: { name: string };
  teacher: { name: string } | null;
};
type TimeSlot = { id: number; startTime: string; endTime: string };

const dayNames = ["", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัสบดี", "วันศุกร์"];

export function scheduleWorkbook(group: string, schedules: ScheduleRow[], periods: TimeSlot[], calendarNotes: Record<number, string> = {}, week = "") {
  const timeById = new Map(periods.map(period => [period.id, period]));
  const rows = [...schedules].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.period.periodNo - b.period.periodNo)
    .map(row => {
      const time = timeById.get(row.period.id);
      return [group, dayNames[row.dayOfWeek] ?? "", row.period.periodNo, time?.startTime ?? "", time?.endTime ?? "",
        row.subject.code, row.subject.name, row.room.name, row.teacher?.name ?? ""];
    });
  // aoa_to_sheet writes string values as text cells, even if they begin with '='.
  const sheet = XLSX.utils.aoa_to_sheet([
    ["กลุ่มเรียน", "วัน", "คาบ", "เริ่ม", "สิ้นสุด", "รหัสวิชา", "รายวิชา", "ห้อง", "ครูผู้สอน"],
    ...rows,
  ]);
  sheet["!cols"] = [16, 14, 6, 9, 9, 16, 35, 20, 25].map(wch => ({ wch }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "ตารางเรียน");
  const notes = Object.entries(calendarNotes).filter(([, note]) => Boolean(note));
  if (notes.length || week) {
    const calendar = XLSX.utils.aoa_to_sheet([
      ["สัปดาห์เริ่ม", "วัน", "หมายเหตุ"],
      ...notes.map(([day, note]) => [week, dayNames[Number(day)] ?? "", note]),
      ...(week && !notes.length ? [[week, "", ""]] : []),
    ]);
    XLSX.utils.book_append_sheet(workbook, calendar, "ปฏิทิน");
  }
  return workbook;
}
