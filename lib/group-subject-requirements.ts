type Subject = { id: number; periodsPerWeek: number };
type Group = { id: number; subjectRequirements?: { subjectId: number; periodsPerWeek: number }[] };

export function requiredPeriodsByGroup(groups: Group[], subjects: Subject[]) {
  return new Map(groups.map(group => {
    const configured = group.subjectRequirements ?? [];
    const rows = configured.length
      ? configured.map(({ subjectId, periodsPerWeek }) => [subjectId, periodsPerWeek] as const)
      : subjects.map(({ id, periodsPerWeek }) => [id, periodsPerWeek] as const);
    return [group.id, new Map(rows)];
  }));
}

export function requirementSignature(requirements: Map<number, Map<number, number>>) {
  const byId = <T>(a: [number, T], b: [number, T]) => a[0] - b[0];
  return JSON.stringify([...requirements.entries()].sort(byId)
    .map(([group, subjects]) => [group, [...subjects.entries()].sort(byId)]));
}

export const pairedRequirementMismatch = "จำนวนคาบวิชาร่วมของกลุ่มที่จับคู่ไม่ตรงกัน";
