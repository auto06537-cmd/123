import { isObject, positiveInt } from "../schedules/data";

export function subjectInput(body: unknown, current?: { isCommon: boolean; pairedMode: string | null }) {
  if (!isObject(body)) return;
  const { code, name, pairedMode } = body;
  const periodsPerWeek = positiveInt(body.periodsPerWeek);
  const isCommon = body.isCommon === undefined ? current?.isCommon ?? false : body.isCommon;
  if (typeof code !== "string" || !code.trim() || typeof name !== "string" || !name.trim() ||
      periodsPerWeek === undefined || typeof isCommon !== "boolean" ||
      (pairedMode !== undefined && pairedMode !== null && pairedMode !== "SHARED_ROOM" && pairedMode !== "SEPARATE_ROOMS") ||
      (!isCommon && pairedMode != null)) return;
  return {
    code: code.trim(), name: name.trim(), periodsPerWeek, isCommon,
    pairedMode: isCommon ? (pairedMode === undefined ? current?.pairedMode ?? null : pairedMode) : null,
  };
}

export function subjectYearsInput(body: unknown): number[] | undefined | null {
  if (!isObject(body) || body.eligibleYears === undefined) return undefined;
  const years = body.eligibleYears;
  if (!Array.isArray(years) || years.length > 3 || years.some(year => typeof year !== "number" || !Number.isInteger(year) || year < 1 || year > 3)) {
    return null;
  }
  return [...new Set<number>(years)].sort();
}
