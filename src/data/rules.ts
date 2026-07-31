import type { AppSettings, AttendanceRecord, Employee, PayrollLine } from "./types";

/** "08:35" → 515 minutes. */
export function toMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const [h, m] = value.split(":");
  const hours = Number(h);
  const minutes = Number(m ?? 0);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return hours * 60 + minutes;
}

export function fromMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export interface ComputedDay {
  /** Heures travaillées, pause déduite. */
  hours: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  status: AttendanceRecord["status"];
  anomaly: string | null;
}

/**
 * Applique les règles métier (horaires de référence, tolérance, pause,
 * heures supplémentaires) à une ligne de pointage.
 */
export function computeDay(
  record: Pick<AttendanceRecord, "checkIn" | "checkOut" | "status" | "comment">,
  settings: AppSettings,
): ComputedDay {
  const start = toMinutes(settings.startAt) ?? 0;
  const end = toMinutes(settings.endAt) ?? 0;
  const reference = Math.max(0, end - start - settings.pauseMinutes);
  const inMin = toMinutes(record.checkIn);
  const outMin = toMinutes(record.checkOut);

  if (inMin == null || outMin == null) {
    return {
      hours: 0,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      overtimeMinutes: 0,
      status: record.status === "justified" ? "justified" : "absent",
      anomaly: record.checkIn && !record.checkOut ? "Sortie manquante" : null,
    };
  }

  const gross = Math.max(0, outMin - inMin);
  const worked = Math.max(0, gross - (gross > settings.pauseMinutes + 120 ? settings.pauseMinutes : 0));
  const late = Math.max(0, inMin - start);
  const lateMinutes = late > settings.toleranceMinutes ? late : 0;
  const earlyLeaveMinutes = Math.max(0, end - outMin);
  const overtimeMinutes = Math.max(0, worked - reference);

  let status: AttendanceRecord["status"] = "present";
  if (record.status === "justified") status = "justified";
  else if (lateMinutes > 0) status = "late";

  const anomaly =
    gross > 14 * 60
      ? "Durée anormale (> 14 h)"
      : outMin <= inMin
        ? "Sortie antérieure à l'entrée"
        : earlyLeaveMinutes > 120
          ? "Départ anticipé important"
          : null;

  return {
    hours: Number((worked / 60).toFixed(2)),
    lateMinutes,
    earlyLeaveMinutes,
    overtimeMinutes,
    status,
    anomaly,
  };
}

/** Recalcule une ligne de pointage complète selon les paramètres. */
export function recomputeRecord(record: AttendanceRecord, settings: AppSettings): AttendanceRecord {
  const computed = computeDay(record, settings);
  return { ...record, hours: computed.hours, status: computed.status };
}

/** Agrège les pointages d'un mois en lignes de paie simplifiées. */
export function buildPayroll(
  employees: Employee[],
  attendance: AttendanceRecord[],
  settings: AppSettings,
  month: string,
): PayrollLine[] {
  return employees.map((employee) => {
    const rows = attendance.filter((r) => r.employeeId === employee.id && r.date.startsWith(month));
    let regular = 0;
    let overtime = 0;
    let lateMinutes = 0;
    let absences = 0;
    let days = 0;

    for (const row of rows) {
      const day = computeDay(row, settings);
      if (day.status === "absent") {
        absences += 1;
        continue;
      }
      days += 1;
      lateMinutes += day.lateMinutes;
      overtime += day.overtimeMinutes / 60;
      regular += Math.max(0, day.hours - day.overtimeMinutes / 60);
    }

    const regularHours = Number(regular.toFixed(2));
    const overtimeHours = Number(overtime.toFixed(2));
    const basePay = Math.round(regularHours * settings.hourlyRate);
    const overtimePay = Math.round(overtimeHours * settings.hourlyRate * settings.overtimeMultiplier);
    const deduction = Math.round((lateMinutes / 60) * settings.hourlyRate);

    return {
      employeeId: employee.id,
      employeeNumber: employee.employeeNumber,
      name: `${employee.firstName} ${employee.lastName}`,
      department: employee.department,
      contract: employee.contract,
      days,
      regularHours,
      overtimeHours,
      absenceDays: absences,
      lateMinutes,
      basePay,
      overtimePay,
      deduction,
      netPay: Math.max(0, basePay + overtimePay - deduction),
    };
  });
}
