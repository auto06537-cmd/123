import { formatEntryGroupsLabel, thaiWeekday } from "@/lib/published-print";

export type PublicationEntry = {
  id: number;
  dayOfWeek: number;
  periodNo: number;
  startTime: string;
  endTime: string;
  subjectCode: string;
  subjectName: string;
  roomName: string;
  teacherName: string | null;
  primaryClassGroupName?: string;
  groups: { groupOrder: number; classGroupId?: number | null; classGroupName: string }[];
};

export default function PublicationEntriesTable({ entries, empty }: { entries: PublicationEntry[]; empty: string }) {
  if (!entries.length) return <p className="py-4 text-sm text-gray-600">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 print:overflow-visible print:rounded-none print:border-0">
      <table className="published-print-table w-full min-w-[42rem] text-left text-sm">
        <thead className="bg-gray-50 text-gray-700">
          <tr>
            <th scope="col" className="w-[17%] px-3 py-2">วันและเวลา</th>
            <th scope="col" className="w-[29%] px-3 py-2">รายวิชา</th>
            <th scope="col" className="w-[22%] px-3 py-2">กลุ่มเรียน</th>
            <th scope="col" className="w-[14%] px-3 py-2">ห้อง</th>
            <th scope="col" className="w-[18%] px-3 py-2">ครูผู้สอน</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {entries.map(entry => (
            <tr key={entry.id}>
              <td className="whitespace-nowrap px-3 py-2 print:whitespace-normal">
                <p className="font-medium text-gray-900">{thaiWeekday(entry.dayOfWeek)} · คาบ {entry.periodNo}</p>
                <p className="text-gray-500">{entry.startTime}–{entry.endTime}</p>
              </td>
              <td className="break-words px-3 py-2">
                <p className="font-medium text-gray-900">{entry.subjectName}</p>
                <span className="block text-xs text-gray-500">{entry.subjectCode}</span>
              </td>
              <td className="break-words px-3 py-2">{formatEntryGroupsLabel(entry)}</td>
              <td className="break-words px-3 py-2">{entry.roomName}</td>
              <td className="break-words px-3 py-2">{entry.teacherName ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
