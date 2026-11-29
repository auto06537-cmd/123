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
  groups: { groupOrder: number; classGroupName: string }[];
};

const weekdays = ["", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"];

export default function PublicationEntriesTable({ entries, empty }: { entries: PublicationEntry[]; empty: string }) {
  if (!entries.length) return <p className="py-4 text-sm text-gray-600">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="w-full min-w-[42rem] text-left text-sm">
        <thead className="bg-gray-50 text-gray-700">
          <tr>{["วันและเวลา", "รายวิชา", "กลุ่มเรียน", "ห้อง", "ครู"].map(label => <th scope="col" key={label} className="px-3 py-2">{label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {entries.map(entry => (
            <tr key={entry.id}>
              <td className="whitespace-nowrap px-3 py-2">
                <p>วัน{weekdays[entry.dayOfWeek] ?? entry.dayOfWeek} · คาบ {entry.periodNo}</p>
                <p className="text-gray-500">{entry.startTime}–{entry.endTime}</p>
              </td>
              <td className="px-3 py-2">{entry.subjectName}<span className="block text-xs text-gray-500">{entry.subjectCode}</span></td>
              <td className="px-3 py-2">{entry.groups.map(group => group.classGroupName).join(", ") || "—"}</td>
              <td className="px-3 py-2">{entry.roomName}</td>
              <td className="px-3 py-2">{entry.teacherName ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
