'use client';

import { hasDatedDutyEnded } from '@/lib/domain/dutySignupWindow';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarRange,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CopyCheck,
  HeartHandshake,
  Plus,
  Repeat,
  Shuffle,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Utensils,
} from 'lucide-react';
import { UserRole } from '@/lib/domain/types';

export type GroupKey = 'infants' | 'toddlers' | 'preschool';
export type FloatingAssignmentMode = 'auto' | GroupKey;
export type DayAssignmentOverride = 'default' | 'floating_auto' | GroupKey;
export type DayKey = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri';
export type CoverageViewMode = 'weekly' | 'monthly';

export interface DayScheduleEntry {
  day: DayKey;
  working: boolean;
  startTime: string;
  endTime: string;
  lateArrivalTime: string;
  earlyLeaveTime: string;
  note: string;
  dayAssignment?: DayAssignmentOverride;
}

export interface StaffMemberSchedule {
  id: string;
  staffName: string;
  roleTitle: string;
  group: GroupKey;
  isFloating: boolean;
  floatingAssignment: FloatingAssignmentMode;
  submittedForNextWeek: boolean;
  days: Record<DayKey, DayScheduleEntry>;
}

export interface ParentShiftStandingRule {
  id: string;
  group: GroupKey;
  dayKey: DayKey;
  startTime: string;
  endTime: string;
  notes?: string;
}

export interface ParentVolunteerDuty {
  id: string;
  source: 'shift_request' | 'kitchen_duty' | 'manual';
  kind: 'group_shift' | 'kitchen_duty' | 'general_volunteer';
  title: string;
  scheduleKind: 'dated' | 'flexible' | 'recurring_weekly' | 'recurring_monthly';
  weekStartIso?: string;
  dayKey?: DayKey;
  dayLabel?: string;
  group?: GroupKey;
  dateIso?: string;
  startTime?: string;
  endTime?: string;
  recurringHours?: number;
  notes?: string;
  status: 'open' | 'assigned' | 'rejected';
  assignedParentFullName: string;
  rejectedReason?: string;
  createdAtIso: string;
}

export interface StaffShortageReport {
  upcomingWeekShortages: number;
  upcomingWeekOpenedForParents: number;
  currentWeekShortages: number;
  currentWeekOpenedForParents: number;
  nextWeekShortages: number;
  nextWeekOpenedForParents: number;
}

interface FloatingAssignmentSummary {
  staffName: string;
  assignedGroup: GroupKey;
  assignedGroupLabel: string;
  modeLabel: string;
}

interface HourlyShortageAlert {
  windowLabel: string;
  shortage: number;
  reasonLabel: string;
}

interface HourlySurplusAlert {
  windowLabel: string;
  surplus: number;
  hasRedundantParent: boolean;
}

interface GroupCoverageCell {
  slotKey: string;
  group: GroupKey;
  groupLabel: string;
  required: number;
  dayStart: string;
  dayEnd: string;
  fixedCount: number;
  floatingNames: string[];
  parentAssignedNames: string[];
  totalEffectiveCount: number;
  workingNames: string[];
  hourlyShortageAlerts: HourlyShortageAlert[];
  hourlySurplusAlerts: HourlySurplusAlert[];
  hasShortage: boolean;
  hasSurplus: boolean;
  surplusCount: number;
  isOpenedForParent: boolean;
  isStandingRuleOpened: boolean;
  standingRuleWindows: string[];
  parentWindowLabel: string;
  assignedParentName: string;
  linkedDutyId?: string;
}

interface KitchenDutyDayCell {
  dutyId: string;
  dateIso: string;
  dateFormatted: string;
  dayKey: DayKey;
  dayLabel: string;
  hoursLabel: string;
  assignedParentName: string;
  isSunToThu: boolean;
}

const GROUPS: Record<GroupKey, { label: string; required: number }> = {
  infants: { label: 'תינוקיה', required: 2 },
  toddlers: { label: 'פעוטות', required: 3 },
  preschool: { label: 'בוגרים', required: 2 },
};

const GROUP_KEYS: GroupKey[] = ['infants', 'toddlers', 'preschool'];

const DAYS: { key: DayKey; label: string; standardStart: string; standardEnd: string }[] = [
  { key: 'sun', label: 'ראשון', standardStart: '07:30', standardEnd: '16:00' },
  { key: 'mon', label: 'שני', standardStart: '07:30', standardEnd: '16:00' },
  { key: 'tue', label: 'שלישי', standardStart: '07:30', standardEnd: '16:00' },
  { key: 'wed', label: 'רביעי', standardStart: '07:30', standardEnd: '16:00' },
  { key: 'thu', label: 'חמישי', standardStart: '07:30', standardEnd: '16:00' },
  { key: 'fri', label: 'שישי', standardStart: '07:30', standardEnd: '12:30' },
];

const ALL_WEEK_DAYS: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'];

const QUARTER_HOURS = ['00', '15', '30', '45'] as const;
const COMMON_HOURS = ['07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17'] as const;

const HEBREW_MONTHS = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
];

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function getSundayOfWeek(referenceDate: Date = new Date()): Date {
  const clean = startOfDay(referenceDate);
  return addDays(clean, -clean.getDay());
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

export function formatFullDateRange(weekSunday: Date): string {
  const weekFriday = addDays(weekSunday, 5);
  return `${formatShortDate(weekSunday)} עד ${formatShortDate(weekFriday)}/${weekFriday.getFullYear()}`;
}

function getWeekSundaysForMonth(year: number, monthIndex0Based: number): Date[] {
  const firstDayOfMonth = new Date(year, monthIndex0Based, 1);
  const lastDayOfMonth = new Date(year, monthIndex0Based + 1, 0);
  let cursor = getSundayOfWeek(firstDayOfMonth);
  const weeks: Date[] = [];

  while (cursor <= lastDayOfMonth) {
    weeks.push(cursor);
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

export function buildDaysMap(
  workingDays: DayKey[],
  adjustments?: Partial<
    Record<
      DayKey,
      {
        lateArrivalTime?: string;
        earlyLeaveTime?: string;
        note?: string;
        dayAssignment?: DayAssignmentOverride;
      }
    >
  >
): Record<DayKey, DayScheduleEntry> {
  const map = {} as Record<DayKey, DayScheduleEntry>;
  for (const d of DAYS) {
    const adj = adjustments?.[d.key];
    map[d.key] = {
      day: d.key,
      working: workingDays.includes(d.key),
      startTime: d.standardStart,
      endTime: d.standardEnd,
      lateArrivalTime: adj?.lateArrivalTime ?? '',
      earlyLeaveTime: adj?.earlyLeaveTime ?? '',
      note: adj?.note ?? '',
      dayAssignment: adj?.dayAssignment ?? 'default',
    };
  }
  return map;
}

export const INITIAL_STAFF_SCHEDULES: StaffMemberSchedule[] = [
  {
    id: 'st-ayala',
    staffName: 'איילה',
    roleTitle: 'צוות בוגרים',
    group: 'preschool',
    isFloating: false,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
  {
    id: 'st-ofra',
    staffName: 'עופרה',
    roleTitle: 'צוות בוגרים',
    group: 'preschool',
    isFloating: false,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
  {
    id: 'st-bat-el',
    staffName: 'בת-אל',
    roleTitle: 'צוות פעוטות',
    group: 'toddlers',
    isFloating: false,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
  {
    id: 'st-talia',
    staffName: 'טליה',
    roleTitle: 'צוות פעוטות',
    group: 'toddlers',
    isFloating: false,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
  {
    id: 'st-lina',
    staffName: 'לינא',
    roleTitle: 'צוות תינוקות',
    group: 'infants',
    isFloating: false,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
  {
    id: 'st-ofir',
    staffName: 'אופיר',
    roleTitle: 'צוות נייד',
    group: 'toddlers',
    isFloating: true,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
  {
    id: 'st-yonatan',
    staffName: 'יונתן',
    roleTitle: 'צוות נייד',
    group: 'infants',
    isFloating: true,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
  {
    id: 'st-may',
    staffName: 'מאי',
    roleTitle: 'צוות נייד',
    group: 'toddlers',
    isFloating: true,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
  {
    id: 'st-noa',
    staffName: 'נועה',
    roleTitle: 'צוות נייד',
    group: 'preschool',
    isFloating: true,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
  {
    id: 'st-orel',
    staffName: 'אוראל',
    roleTitle: 'צוות נייד',
    group: 'toddlers',
    isFloating: true,
    floatingAssignment: 'auto',
    submittedForNextWeek: true,
    days: buildDaysMap(ALL_WEEK_DAYS),
  },
];

function normalizePersonName(raw?: string | null): string {
  return (raw ?? '')
    .replace(/\(הורה\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function timeToMinutes(hhmm?: string | null): number | null {
  if (!hhmm) return null;
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

function minutesToHhmm(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function normalizeQuarterTime(raw: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(raw.trim());
  if (!match) return '07:30';
  const hNum = Math.min(17, Math.max(7, Number(match[1])));
  const hourStr = String(hNum).padStart(2, '0');
  const mNum = Number(match[2]);
  const nearestQuarter =
    QUARTER_HOURS.reduce((best, q) => {
      const qVal = Number(q);
      return Math.abs(qVal - mNum) < Math.abs(Number(best) - mNum) ? q : best;
    }, '00') ?? '00';
  return `${hourStr}:${nearestQuarter}`;
}

function isDutyInPastWeek(duty: ParentVolunteerDuty, currentWeekIso: string): boolean {
  if (duty.scheduleKind !== 'dated') return false;
  if (duty.weekStartIso) {
    return duty.weekStartIso < currentWeekIso;
  }
  if (duty.dateIso) {
    const dutyWeekIso = toIsoDate(getSundayOfWeek(new Date(`${duty.dateIso}T12:00:00`)));
    return dutyWeekIso < currentWeekIso;
  }
  return false;
}

interface QuarterTimeSelectProps {
  value: string;
  onChange: (nextVal: string) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
  defaultHour?: string;
  defaultMinute?: string;
  ariaLabel?: string;
}

function QuarterTimeSelect({
  value,
  onChange,
  allowEmpty = false,
  emptyLabel = 'ללא',
  defaultHour = '07',
  defaultMinute = '30',
  ariaLabel,
}: QuarterTimeSelectProps) {
  const isEmpty = !value.trim();
  const normalized = isEmpty
    ? `${defaultHour}:${defaultMinute}`
    : normalizeQuarterTime(value);
  const [hh, mm] = normalized.split(':');

  function handleActivateOrChange(nextHh: string, nextMm: string) {
    onChange(`${nextHh}:${nextMm}`);
  }

  return (
    <div className="inline-flex items-center gap-1.5" aria-label={ariaLabel}>
      {allowEmpty && (
        <button
          type="button"
          onClick={() => {
            if (isEmpty) {
              onChange(`${defaultHour}:${defaultMinute}`);
            } else {
              onChange('');
            }
          }}
          className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
            isEmpty
              ? 'bg-slate-100 border-slate-300 text-slate-600'
              : 'bg-amber-100 border-amber-300 text-amber-950'
          }`}
          title={
            isEmpty
              ? `לחץ לבחירת שעה (ברירת מחדל ${defaultHour}:${defaultMinute})`
              : 'נקה שעה'
          }
        >
          {isEmpty ? emptyLabel : 'נקה'}
        </button>
      )}

      {(!allowEmpty || !isEmpty) && (
        <div dir="ltr" className="inline-flex items-center gap-1">
          <select
            value={hh}
            onChange={(e) => handleActivateOrChange(e.target.value, mm)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
            aria-label="שעה"
          >
            {COMMON_HOURS.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>

          <span className="text-xs font-bold text-slate-500">:</span>

          <select
            value={mm}
            onChange={(e) => handleActivateOrChange(hh, e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
            aria-label="דקות"
          >
            {QUARTER_HOURS.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

function resolveDayAssignment(
  st: StaffMemberSchedule,
  entry: DayScheduleEntry
): { mode: 'auto' | 'fixed'; group: GroupKey } {
  const override = entry.dayAssignment ?? 'default';

  if (override === 'floating_auto') {
    return { mode: 'auto', group: st.group };
  }
  if (override === 'infants' || override === 'toddlers' || override === 'preschool') {
    return { mode: 'fixed', group: override };
  }

  if (st.isFloating) {
    if (st.floatingAssignment === 'auto') {
      return { mode: 'auto', group: st.group };
    }
    return { mode: 'fixed', group: st.floatingAssignment };
  }
  return { mode: 'fixed', group: st.group };
}

function getStaffGroupLabel(
  st: Pick<StaffMemberSchedule, 'isFloating' | 'group' | 'floatingAssignment'>
): string {
  if (!st.isFloating) return GROUPS[st.group].label;
  if (st.floatingAssignment === 'auto') {
    return `נייד/ת (אוטומטי • ברירת מחדל: ${GROUPS[st.group].label})`;
  }
  return `נייד/ת → ${GROUPS[st.floatingAssignment].label} (ברירת מחדל: ${GROUPS[st.group].label})`;
}

function getEffectiveEndMinutes(
  entry: DayScheduleEntry,
  standardStartMins: number,
  standardEndMins: number
): number {
  const earlyMins = timeToMinutes(entry.earlyLeaveTime);
  if (earlyMins !== null && earlyMins > standardStartMins && earlyMins < standardEndMins) {
    return earlyMins;
  }
  return standardEndMins;
}

function isPresentAtMinute(
  entry: DayScheduleEntry,
  minuteOfDay: number,
  standardStartMins: number,
  standardEndMins: number
): boolean {
  if (!entry.working) return false;
  const lateMins = timeToMinutes(entry.lateArrivalTime);
  const effectiveStart =
    lateMins !== null && lateMins > standardStartMins && lateMins < standardEndMins
      ? lateMins
      : standardStartMins;
  const effectiveEnd = getEffectiveEndMinutes(entry, standardStartMins, standardEndMins);

  return minuteOfDay >= effectiveStart && minuteOfDay < effectiveEnd;
}

function compressMinuteIntervals(
  minutes: number[],
  stepMins: number,
  getValueAtMinute: (m: number) => {
    key: string;
    shortage: number;
    surplus: number;
    reasonLabel: string;
    hasRedundantParent: boolean;
  } | null
): {
  shortages: HourlyShortageAlert[];
  surpluses: HourlySurplusAlert[];
} {
  const shortages: HourlyShortageAlert[] = [];
  const surpluses: HourlySurplusAlert[] = [];

  let currentShortage: {
    startMins: number;
    endMins: number;
    shortage: number;
    reasonLabel: string;
  } | null = null;

  let currentSurplus: {
    startMins: number;
    endMins: number;
    surplus: number;
    hasRedundantParent: boolean;
  } | null = null;

  function flushShortage() {
    if (!currentShortage) return;
    shortages.push({
      windowLabel: `${minutesToHhmm(currentShortage.startMins)}–${minutesToHhmm(
        currentShortage.endMins
      )}`,
      shortage: currentShortage.shortage,
      reasonLabel: currentShortage.reasonLabel,
    });
    currentShortage = null;
  }

  function flushSurplus() {
    if (!currentSurplus) return;
    surpluses.push({
      windowLabel: `${minutesToHhmm(currentSurplus.startMins)}–${minutesToHhmm(
        currentSurplus.endMins
      )}`,
      surplus: currentSurplus.surplus,
      hasRedundantParent: currentSurplus.hasRedundantParent,
    });
    currentSurplus = null;
  }

  for (const m of minutes) {
    const info = getValueAtMinute(m);
    const intervalEnd = m + stepMins;

    if (info && info.shortage > 0) {
      flushSurplus();
      if (
        currentShortage &&
        currentShortage.endMins === m &&
        currentShortage.shortage === info.shortage &&
        currentShortage.reasonLabel === info.reasonLabel
      ) {
        currentShortage.endMins = intervalEnd;
      } else {
        flushShortage();
        currentShortage = {
          startMins: m,
          endMins: intervalEnd,
          shortage: info.shortage,
          reasonLabel: info.reasonLabel,
        };
      }
    } else {
      flushShortage();
    }

    if (info && info.surplus > 0) {
      if (
        currentSurplus &&
        currentSurplus.endMins === m &&
        currentSurplus.surplus === info.surplus &&
        currentSurplus.hasRedundantParent === info.hasRedundantParent
      ) {
        currentSurplus.endMins = intervalEnd;
      } else {
        flushSurplus();
        currentSurplus = {
          startMins: m,
          endMins: intervalEnd,
          surplus: info.surplus,
          hasRedundantParent: info.hasRedundantParent,
        };
      }
    } else {
      flushSurplus();
    }
  }

  flushShortage();
  flushSurplus();

  return { shortages, surpluses };
}

function evaluateDayCoverage(
  schedules: StaffMemberSchedule[],
  weekStartIso: string,
  dayKey: DayKey,
  standardStart: string,
  standardEnd: string,
  parentDuties: ParentVolunteerDuty[],
  standingRules: ParentShiftStandingRule[]
): { cells: GroupCoverageCell[]; floatingAssignments: FloatingAssignmentSummary[] } {
  const standardStartMins = timeToMinutes(standardStart) ?? 450;
  const standardEndMins = timeToMinutes(standardEnd) ?? 960;

  const workingToday = schedules
    .filter((st) => st.days[dayKey]?.working)
    .map((st) => {
      const entry = st.days[dayKey];
      const resolved = resolveDayAssignment(st, entry);
      return {
        staff: st,
        entry,
        mode: resolved.mode,
        group: resolved.group,
      };
    });

  const fixedToday = workingToday.filter((w) => w.mode === 'fixed');
  const autoToday = workingToday.filter((w) => w.mode === 'auto');

  const floatingByGroup: Record<GroupKey, string[]> = {
    infants: [],
    toddlers: [],
    preschool: [],
  };
  const floatingAssignments: FloatingAssignmentSummary[] = [];

  function getStaffCumulativeCountInGroupAt(group: GroupKey, minuteOfDay: number): number {
    const fixedPresent = fixedToday.filter(
      (w) =>
        w.group === group &&
        isPresentAtMinute(w.entry, minuteOfDay, standardStartMins, standardEndMins)
    ).length;

    const autoPresent = autoToday.filter(
      (w) =>
        floatingByGroup[group].includes(w.staff.staffName) &&
        isPresentAtMinute(w.entry, minuteOfDay, standardStartMins, standardEndMins)
    ).length;

    return fixedPresent + autoPresent;
  }

  for (const w of autoToday) {
    let bestGroup: GroupKey | null = null;
    let maxDeficit = 0;

    for (const g of GROUP_KEYS) {
      const req = GROUPS[g].required;
      const startDeficit = Math.max(0, req - getStaffCumulativeCountInGroupAt(g, standardStartMins));
      const midDeficit = Math.max(
        0,
        req -
          getStaffCumulativeCountInGroupAt(
            g,
            Math.floor((standardStartMins + standardEndMins) / 2)
          )
      );
      const endDeficit = Math.max(
        0,
        req - getStaffCumulativeCountInGroupAt(g, Math.max(standardStartMins, standardEndMins - 1))
      );
      const peakDeficit = Math.max(startDeficit, midDeficit, endDeficit);

      if (peakDeficit > maxDeficit) {
        maxDeficit = peakDeficit;
        bestGroup = g;
      }
    }

    if (!bestGroup) {
      const pref = w.staff.group;
      const prefCount = getStaffCumulativeCountInGroupAt(pref, standardStartMins);
      if (prefCount < GROUPS[pref].required) {
        bestGroup = pref;
      } else {
        let lowestRatio = Infinity;
        for (const g of GROUP_KEYS) {
          const req = GROUPS[g].required;
          const countNow = getStaffCumulativeCountInGroupAt(g, standardStartMins);
          const ratio = countNow / req;
          if (ratio < lowestRatio) {
            lowestRatio = ratio;
            bestGroup = g;
          }
        }
      }
    }

    const chosenGroup = bestGroup ?? w.staff.group;
    floatingByGroup[chosenGroup].push(w.staff.staffName);
    floatingAssignments.push({
      staffName: w.staff.staffName,
      assignedGroup: chosenGroup,
      assignedGroupLabel: GROUPS[chosenGroup].label,
      modeLabel: w.entry.dayAssignment === 'floating_auto' ? 'נייד יומי' : 'אוטומטי',
    });
  }

  const stepMins = 15;
  const dayMinuteSlots: number[] = [];
  for (let m = standardStartMins; m < standardEndMins; m += stepMins) {
    dayMinuteSlots.push(m);
  }

  const cells: GroupCoverageCell[] = GROUP_KEYS.map((group) => {
    const groupCfg = GROUPS[group];
    const slotKey = `shift-${weekStartIso}-${dayKey}-${group}`;
    const linkedDuty = parentDuties.find(
      (pd) =>
        pd.kind === 'group_shift' &&
        pd.weekStartIso === weekStartIso &&
        pd.dayKey === dayKey &&
        pd.group === group &&
        pd.status !== 'rejected'
    );

    const matchingRules = standingRules.filter(
      (r) => r.group === group && r.dayKey === dayKey
    );
    const isStandingRuleOpened = matchingRules.length > 0;
    const standingRuleWindows = matchingRules.map((r) => `${r.startTime}–${r.endTime}`);

    const assignedParent = normalizePersonName(linkedDuty?.assignedParentFullName);
    const parentAssignedNames = assignedParent ? [assignedParent] : [];

    const parentStartMins =
      timeToMinutes(linkedDuty?.startTime) ??
      timeToMinutes(matchingRules[0]?.startTime) ??
      standardStartMins;
    const parentEndMins =
      timeToMinutes(linkedDuty?.endTime) ??
      timeToMinutes(matchingRules[0]?.endTime) ??
      standardEndMins;
    const parentWindowLabel = `${minutesToHhmm(parentStartMins)}–${minutesToHhmm(parentEndMins)}`;

    const groupAssignedWorkers = workingToday
      .filter((w) => {
        if (w.mode === 'fixed') return w.group === group;
        return floatingByGroup[group].includes(w.staff.staffName);
      })
      .map((w) => ({
        staffName: w.staff.staffName,
        entry: w.entry,
        isFloatingWorker: w.mode === 'auto',
        isOverridden: (w.entry.dayAssignment ?? 'default') !== 'default',
      }));

    const fixedCount = groupAssignedWorkers.filter((w) => !w.isFloatingWorker).length;
    const floatingNames = floatingByGroup[group];

    const workingNames = [
      ...groupAssignedWorkers
        .filter((w) => !w.isFloatingWorker)
        .map((w) => (w.isOverridden ? `${w.staffName} (שינוי יומי)` : w.staffName)),
      ...floatingNames.map((n) => `${n} (נייד)`),
      ...parentAssignedNames.map((p) => `${p} (הורה)`),
    ];

    // בדיקה מדויקת שעה אחר שעה (במרווחי 15 דקות) מול שעות ההורה והתקן
    const { shortages: hourlyShortageAlerts, surpluses: hourlySurplusAlerts } =
      compressMinuteIntervals(dayMinuteSlots, stepMins, (m) => {
        const staffPresent = groupAssignedWorkers.filter((w) =>
          isPresentAtMinute(w.entry, m, standardStartMins, standardEndMins)
        ).length;

        // בודק אם יש איש צוות עם יציאה מוקדמת שיוצא מאוחר יותר משעת הגעת ההורה
        const earlyLeavingWorkerOverlapCount = groupAssignedWorkers.filter((w) => {
          const earlyMins = timeToMinutes(w.entry.earlyLeaveTime);
          if (
            earlyMins === null ||
            earlyMins <= standardStartMins ||
            earlyMins >= standardEndMins
          ) {
            return false;
          }
          const lateMins = timeToMinutes(w.entry.lateArrivalTime);
          const effStart =
            lateMins !== null && lateMins > standardStartMins && lateMins < standardEndMins
              ? lateMins
              : standardStartMins;
          const isWorkerHere = m >= effStart && m < earlyMins;
          const isParentAlreadyHere =
            Boolean(assignedParent) && m >= parentStartMins && m < parentEndMins;
          return isWorkerHere && isParentAlreadyHere;
        }).length;

        const parentActiveNow =
          Boolean(assignedParent) && m >= parentStartMins && m < parentEndMins;
        const parentPresentNow = parentActiveNow ? 1 : 0;

        if (parentActiveNow) {
          // הורה נמצא בחלון זה:
          // 1. אם הצוות יוצא מוקדם יותר משעת הגעת ההורה -> חוסר בפער שעות
          // 2. אם הצוות נשאר מעבר לתקן (או עובד עם יציאה מוקדמת עדיין נמצא בזמן שההורה כבר הגיע, למשל הורה הגיע ב-13:00 וגננת יוצאת ב-14:00) -> עודף
          // 3. אם הצוות בדיוק מכסה את התקן בלי חפיפת יציאה מאוחרת של עובד שיוצא מוקדם -> מאוזן
          if (staffPresent < groupCfg.required) {
            const gap = groupCfg.required - (staffPresent + parentPresentNow);
            if (gap > 0) {
              return {
                key: `parent-gap-${gap}`,
                shortage: gap,
                surplus: 0,
                reasonLabel: 'פער לפני הגעת הורה',
                hasRedundantParent: false,
              };
            }
            if (earlyLeavingWorkerOverlapCount > 0) {
              return {
                key: `parent-early-overlap-${earlyLeavingWorkerOverlapCount}`,
                shortage: 0,
                surplus: earlyLeavingWorkerOverlapCount,
                reasonLabel: '',
                hasRedundantParent: true,
              };
            }
          } else if (staffPresent > groupCfg.required) {
            return {
              key: `parent-surplus-${staffPresent - groupCfg.required}`,
              shortage: 0,
              surplus: staffPresent - groupCfg.required,
              reasonLabel: '',
              hasRedundantParent: true,
            };
          } else if (earlyLeavingWorkerOverlapCount > 0) {
            return {
              key: `parent-exact-overlap-${earlyLeavingWorkerOverlapCount}`,
              shortage: 0,
              surplus: earlyLeavingWorkerOverlapCount,
              reasonLabel: '',
              hasRedundantParent: true,
            };
          }

          return {
            key: 'parent-exact',
            shortage: 0,
            surplus: 0,
            reasonLabel: '',
            hasRedundantParent: false,
          };
        }

        // אין הורה בחלון שעות זה -> בדיקה שעתית רגילה מול התקן
        if (staffPresent < groupCfg.required) {
          return {
            key: `staff-short-${groupCfg.required - staffPresent}`,
            shortage: groupCfg.required - staffPresent,
            surplus: 0,
            reasonLabel: 'חסר צוות',
            hasRedundantParent: false,
          };
        }

        if (staffPresent > groupCfg.required) {
          return {
            key: `staff-surplus-${staffPresent - groupCfg.required}`,
            shortage: 0,
            surplus: staffPresent - groupCfg.required,
            reasonLabel: '',
            hasRedundantParent: false,
          };
        }

        return null;
      });

    const totalEffectiveCount =
      fixedCount + floatingNames.length + parentAssignedNames.length;

    const surplusCount = hourlySurplusAlerts.reduce((acc, s) => Math.max(acc, s.surplus), 0);
    const hasSurplus = hourlySurplusAlerts.length > 0;
    const hasShortage = hourlyShortageAlerts.length > 0;

    return {
      slotKey,
      group,
      groupLabel: groupCfg.label,
      required: groupCfg.required,
      dayStart: standardStart,
      dayEnd: standardEnd,
      fixedCount,
      floatingNames,
      parentAssignedNames,
      totalEffectiveCount,
      workingNames,
      hourlyShortageAlerts,
      hourlySurplusAlerts,
      hasShortage,
      hasSurplus,
      surplusCount,
      isOpenedForParent: Boolean(linkedDuty) || isStandingRuleOpened,
      isStandingRuleOpened,
      standingRuleWindows,
      parentWindowLabel,
      assignedParentName: assignedParent,
      linkedDutyId: linkedDuty?.id,
    };
  });

  return { cells, floatingAssignments };
}

function summarizeStaffShortagesForWeek(
  schedules: StaffMemberSchedule[],
  weekSunday: Date,
  parentDuties: ParentVolunteerDuty[],
  standingRules: ParentShiftStandingRule[]
): {
  shortagesCount: number;
  openedForParentsCount: number;
} {
  const weekIso = toIsoDate(weekSunday);
  let shortagesCount = 0;
  let openedForParentsCount = 0;

  for (let idx = 0; idx < DAYS.length; idx++) {
    const day = DAYS[idx];
    const evaluated = evaluateDayCoverage(
      schedules,
      weekIso,
      day.key,
      day.standardStart,
      day.standardEnd,
      parentDuties,
      standingRules
    );

    for (const cell of evaluated.cells) {
      const alertCount = cell.hourlyShortageAlerts.length;
      if (alertCount > 0) {
        shortagesCount += alertCount;
        if (cell.isOpenedForParent) {
          openedForParentsCount += alertCount;
        }
      }
    }
  }

  return { shortagesCount, openedForParentsCount };
}

interface StaffScheduleModuleProps {
  role: UserRole;
  roleLabel: string;
  loggedInStaffId?: string;
  staffSchedules: StaffMemberSchedule[];
  setStaffSchedules: React.Dispatch<React.SetStateAction<StaffMemberSchedule[]>>;
  parentDuties: ParentVolunteerDuty[];
  setParentDuties: React.Dispatch<React.SetStateAction<ParentVolunteerDuty[]>>;
  parentShiftRules: ParentShiftStandingRule[];
  setParentShiftRules: React.Dispatch<React.SetStateAction<ParentShiftStandingRule[]>>;
  onShortageStatsChange?: (stats: StaffShortageReport) => void;
  signupPending: boolean;
  activeSignupKey: string | null;
  setActiveSignupKey: React.Dispatch<React.SetStateAction<string | null>>;
  parentFirstName: string;
  setParentFirstName: React.Dispatch<React.SetStateAction<string>>;
  parentLastName: string;
  setParentLastName: React.Dispatch<React.SetStateAction<string>>;
  onParentSignupForSlot: (params: {
    slotKey: string;
    fullName: string;
    kind: 'kitchen_duty' | 'group_shift';
    title: string;
    weekStartIso: string;
    dayKey: DayKey;
    dayLabel: string;
    dateIso: string;
    startTime: string;
    endTime: string;
    group?: GroupKey;
  }) => void;
  onRejectDutyAssignment: (dutyId: string) => void;
}

const STORAGE_PREFIX = 'gan_erp_staff_schedules_v1';
const MAX_PARENT_WEEKS_AHEAD = 4;
const COPY_FUTURE_WEEKS_COUNT = 8;

function loadWeekSchedulesFromStorage(weekIso: string): StaffMemberSchedule[] {
  try {
    if (typeof window === 'undefined') return INITIAL_STAFF_SCHEDULES;
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}__${weekIso}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((st: StaffMemberSchedule) => {
          const updatedDays = { ...st.days };
          for (const d of DAYS) {
            if (updatedDays[d.key] && updatedDays[d.key].startTime === '08:00') {
              updatedDays[d.key] = { ...updatedDays[d.key], startTime: d.standardStart };
            }
          }
          return { ...st, days: updatedDays };
        });
      }
    }
  } catch {
    // מתעלם משגיאות אחסון
  }
  return INITIAL_STAFF_SCHEDULES;
}

function saveWeekSchedulesToStorage(weekIso: string, schedules: StaffMemberSchedule[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(`${STORAGE_PREFIX}__${weekIso}`, JSON.stringify(schedules));
  } catch {
    // מתעלם משגיאות אחסון
  }
}

export default function StaffScheduleModule({
  role,
  roleLabel,
  loggedInStaffId,
  staffSchedules,
  setStaffSchedules,
  parentDuties,
  setParentDuties,
  parentShiftRules,
  setParentShiftRules,
  onShortageStatsChange,
  signupPending,
  activeSignupKey,
  setActiveSignupKey,
  parentFirstName,
  setParentFirstName,
  parentLastName,
  setParentLastName,
  onParentSignupForSlot,
  onRejectDutyAssignment,
}: StaffScheduleModuleProps) {
  const isParentGuest = role === 'parent';
  const isStaffView = role === 'staff';
  const canManageAllStaff =
    role === 'admin' || role === 'shift_manager' || role === 'volunteer_coord';
  const canViewCoverageMatrix = !isParentGuest;
  const canViewOrSignupKitchen = isParentGuest || canManageAllStaff;

  const selfStaffId = loggedInStaffId || 'st-ayala';

  const baseCurrentWeekSunday = useMemo(() => getSundayOfWeek(new Date()), []);
  const baseCurrentWeekIso = toIsoDate(baseCurrentWeekSunday);
  const upcomingWeekSunday = useMemo(
    () => addDays(baseCurrentWeekSunday, 7),
    [baseCurrentWeekSunday]
  );
  const upcomingWeekIso = toIsoDate(upcomingWeekSunday);

  const maxParentAllowedSunday = useMemo(
    () => addDays(baseCurrentWeekSunday, MAX_PARENT_WEEKS_AHEAD * 7),
    [baseCurrentWeekSunday]
  );

  const [selectedWeekSunday, setSelectedWeekSunday] = useState<Date>(
    () => baseCurrentWeekSunday
  );
  const [coverageViewMode, setCoverageViewMode] = useState<CoverageViewMode>('weekly');
  const [selectedMonthCursor, setSelectedMonthCursor] = useState<Date>(
    () => new Date(baseCurrentWeekSunday.getFullYear(), baseCurrentWeekSunday.getMonth(), 1)
  );

  const selectedWeekIso = toIsoDate(selectedWeekSunday);
  const weekDateRangeLabel = formatFullDateRange(selectedWeekSunday);
  const weekStorageKey = `${STORAGE_PREFIX}__${selectedWeekIso}`;

  // הלו"ז המאושר שמוצג בלוח השיבוצים ומועבר להורים/דוחות (מתעדכן רק בלחיצה על "שלח לו"ז")
  const [publishedSchedules, setPublishedSchedules] = useState<StaffMemberSchedule[]>(() =>
    loadWeekSchedulesFromStorage(baseCurrentWeekIso)
  );
  // טיוטת עריכה מקומית — משתנה מיד בעת עריכה, אך נשמרת ומפורסמת רק בלחיצה על "שלח לו"ז"
  const [draftSchedules, setDraftSchedules] = useState<StaffMemberSchedule[]>(() =>
    loadWeekSchedulesFromStorage(baseCurrentWeekIso)
  );

  useEffect(() => {
    setSelectedWeekSunday((prev) => (prev < baseCurrentWeekSunday ? baseCurrentWeekSunday : prev));
  }, [baseCurrentWeekSunday]);

  useEffect(() => {
    const hasExpiredDatedDuties = parentDuties.some((d) =>
      isDutyInPastWeek(d, baseCurrentWeekIso)
    );
    if (!hasExpiredDatedDuties) return;

    setParentDuties((prev) =>
      prev.filter((d) => !isDutyInPastWeek(d, baseCurrentWeekIso))
    );
  }, [parentDuties, baseCurrentWeekIso, setParentDuties]);

  useEffect(() => {
    if (!canManageAllStaff) return;

    const candidateWeeks = Array.from({ length: 6 }, (_, i) =>
      addDays(baseCurrentWeekSunday, i * 7)
    );

    const desiredBySlot = new Map<
      string,
      {
        slotKey: string;
        weekStartIso: string;
        dayKey: DayKey;
        dayLabel: string;
        dateIso: string;
        group: GroupKey;
        startTime: string;
        endTime: string;
        notes?: string;
      }
    >();

    for (const sun of candidateWeeks) {
      const wIso = toIsoDate(sun);
      const wSchedules =
        wIso === selectedWeekIso ? publishedSchedules : loadWeekSchedulesFromStorage(wIso);

      DAYS.forEach((day, idx) => {
        const dDate = addDays(sun, idx);
        const dIso = toIsoDate(dDate);
        const evaluated = evaluateDayCoverage(
          wSchedules,
          wIso,
          day.key,
          day.standardStart,
          day.standardEnd,
          parentDuties,
          parentShiftRules
        );

        for (const cell of evaluated.cells) {
          const hasAnyShortage = cell.hourlyShortageAlerts.length > 0;

          if (!hasAnyShortage && !cell.isStandingRuleOpened) {
            continue;
          }

          let startTime = cell.dayStart;
          let endTime = cell.dayEnd;
          const reasons: string[] = [];

          if (cell.isStandingRuleOpened && cell.standingRuleWindows.length > 0) {
            const [rStart, rEnd] = cell.standingRuleWindows[0].split('–');
            if (rStart && rEnd) {
              startTime = rStart;
              endTime = rEnd;
            }
            reasons.push(`כלל קבוע: ${cell.standingRuleWindows.join(', ')}`);
          }

          if (hasAnyShortage) {
            const firstAlert = cell.hourlyShortageAlerts[0];
            const [aStart, aEnd] = firstAlert.windowLabel.split('–');
            if (!cell.isStandingRuleOpened && aStart && aEnd) {
              startTime = aStart;
              endTime = aEnd;
            }
            reasons.push(
              `חוסר בשעות (${cell.hourlyShortageAlerts.map((a) => a.windowLabel).join(', ')})`
            );
          }

          desiredBySlot.set(cell.slotKey, {
            slotKey: cell.slotKey,
            weekStartIso: wIso,
            dayKey: day.key,
            dayLabel: `${day.label} (${formatShortDate(dDate)})`,
            dateIso: dIso,
            group: cell.group,
            startTime,
            endTime,
            notes: reasons.join(' | ') || undefined,
          });
        }
      });
    }

    let changed = false;
    const nextDuties: ParentVolunteerDuty[] = [];

    for (const duty of parentDuties) {
      if (duty.kind !== 'group_shift' || duty.status === 'rejected') {
        nextDuties.push(duty);
        continue;
      }

      const slotKey =
        duty.weekStartIso && duty.dayKey && duty.group
          ? `shift-${duty.weekStartIso}-${duty.dayKey}-${duty.group}`
          : duty.id;
      const desired = desiredBySlot.get(slotKey);
      const hasAssignedParent = normalizePersonName(duty.assignedParentFullName) !== '';

      if (!desired) {
        if (hasAssignedParent) {
          nextDuties.push(duty);
        } else {
          changed = true;
        }
        continue;
      }

      const expectedTitle = `הורה למשמרת ${GROUPS[desired.group].label} — יום ${desired.dayLabel}`;
      const needsUpdate =
        duty.title !== expectedTitle ||
        duty.startTime !== desired.startTime ||
        duty.endTime !== desired.endTime ||
        (duty.notes || '') !== (desired.notes || '');

      if (needsUpdate) {
        changed = true;
        nextDuties.push({
          ...duty,
          title: expectedTitle,
          weekStartIso: desired.weekStartIso,
          dayKey: desired.dayKey,
          dayLabel: desired.dayLabel,
          dateIso: desired.dateIso,
          group: desired.group,
          startTime: desired.startTime,
          endTime: desired.endTime,
          notes: desired.notes,
        });
      } else {
        nextDuties.push(duty);
      }
    }

    const existingKeys = new Set(
      nextDuties
        .filter((d) => d.kind === 'group_shift' && d.status !== 'rejected')
        .map((d) =>
          d.weekStartIso && d.dayKey && d.group
            ? `shift-${d.weekStartIso}-${d.dayKey}-${d.group}`
            : d.id
        )
    );

    for (const [slotKey, desired] of desiredBySlot.entries()) {
      if (existingKeys.has(slotKey)) continue;
      changed = true;
      nextDuties.unshift({
        id: slotKey,
        source: 'shift_request',
        kind: 'group_shift',
        title: `הורה למשמרת ${GROUPS[desired.group].label} — יום ${desired.dayLabel}`,
        scheduleKind: 'dated',
        weekStartIso: desired.weekStartIso,
        dayKey: desired.dayKey,
        dayLabel: desired.dayLabel,
        dateIso: desired.dateIso,
        group: desired.group,
        startTime: desired.startTime,
        endTime: desired.endTime,
        notes: desired.notes,
        status: 'open',
        assignedParentFullName: '',
        createdAtIso: new Date().toISOString(),
      });
    }

    if (changed) {
      setParentDuties(nextDuties);
    }
  }, [
    canManageAllStaff,
    baseCurrentWeekSunday,
    selectedWeekIso,
    publishedSchedules,
    parentDuties,
    parentShiftRules,
    setParentDuties,
  ]);

  const [selectedStaffId, setSelectedStaffId] = useState<string>(selfStaffId);
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);

  const [isCopyPickerOpen, setIsCopyPickerOpen] = useState(false);
  const [selectedTargetWeekIsos, setSelectedTargetWeekIsos] = useState<string[]>([]);

  const [ruleGroup, setRuleGroup] = useState<GroupKey>('preschool');
  const [ruleDayKey, setRuleDayKey] = useState<DayKey>('sun');
  const [ruleStartTime, setRuleStartTime] = useState('07:30');
  const [ruleEndTime, setRuleEndTime] = useState('16:00');
  const [ruleNotes, setRuleNotes] = useState('');

  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRoleTitle, setNewStaffRoleTitle] = useState('צוות חינוכי');
  const [newStaffGroup, setNewStaffGroup] = useState<GroupKey>('toddlers');
  const [newStaffIsFloating, setNewStaffIsFloating] = useState(false);
  const [newStaffFloatingMode, setNewStaffFloatingMode] =
    useState<FloatingAssignmentMode>('auto');

  useEffect(() => {
    setSelectedStaffId(selfStaffId);
  }, [selfStaffId]);

  useEffect(() => {
    const loaded = loadWeekSchedulesFromStorage(selectedWeekIso);
    setPublishedSchedules(loaded);
    setDraftSchedules(loaded);
    setStaffSchedules(loaded);
  }, [weekStorageKey, selectedWeekIso, setStaffSchedules]);

  const futureSelectableWeeks = useMemo(() => {
    const list: { weekIso: string; sunday: Date; rangeLabel: string; offset: number }[] = [];
    for (let i = 1; i <= COPY_FUTURE_WEEKS_COUNT; i++) {
      const sun = addDays(selectedWeekSunday, i * 7);
      list.push({
        weekIso: toIsoDate(sun),
        sunday: sun,
        rangeLabel: formatFullDateRange(sun),
        offset: i,
      });
    }
    return list;
  }, [selectedWeekSunday]);

  const editableWeekOptions = useMemo(() => {
    const list: { weekIso: string; sunday: Date; rangeLabel: string; label: string }[] = [];
    for (let offset = 0; offset <= 6; offset++) {
      const sun = addDays(baseCurrentWeekSunday, offset * 7);
      const tag =
        offset === 0
          ? 'השבוע הנוכחי'
          : offset === 1
          ? 'השבוע הבא'
          : `שבוע +${offset}`;
      list.push({
        weekIso: toIsoDate(sun),
        sunday: sun,
        rangeLabel: formatFullDateRange(sun),
        label: `${tag} (${formatFullDateRange(sun)})`,
      });
    }
    return list;
  }, [baseCurrentWeekSunday]);

  useEffect(() => {
    setIsCopyPickerOpen(false);
    setSelectedTargetWeekIsos(
      futureSelectableWeeks.slice(0, 2).map((w) => w.weekIso)
    );
  }, [selectedWeekIso, futureSelectableWeeks]);

  const activeTargetStaffId = canManageAllStaff ? selectedStaffId : selfStaffId;
  const currentEditingStaff = draftSchedules.find((s) => s.id === activeTargetStaffId);

  const hasUnsavedDraftChanges = useMemo(() => {
    return JSON.stringify(draftSchedules) !== JSON.stringify(publishedSchedules);
  }, [draftSchedules, publishedSchedules]);

  const weeklyCoverage = useMemo(() => {
    return DAYS.map((day, idx) => {
      const dayDate = addDays(selectedWeekSunday, idx);
      const dayIso = toIsoDate(dayDate);
      const isSunToThu = day.key !== 'fri';

      const evaluated = evaluateDayCoverage(
        publishedSchedules,
        selectedWeekIso,
        day.key,
        day.standardStart,
        day.standardEnd,
        parentDuties,
        parentShiftRules
      );

      const kitchenDuty = parentDuties.find(
        (pd) =>
          pd.kind === 'kitchen_duty' &&
          pd.dateIso === dayIso &&
          pd.status !== 'rejected'
      );

      const kitchenCell: KitchenDutyDayCell = {
        dutyId: kitchenDuty?.id ?? `duty-kitchen-auto-${dayIso}`,
        dateIso: dayIso,
        dateFormatted: formatShortDate(dayDate),
        dayKey: day.key,
        dayLabel: day.label,
        hoursLabel: `${day.standardStart}–${day.standardEnd}`,
        assignedParentName: normalizePersonName(kitchenDuty?.assignedParentFullName),
        isSunToThu,
      };

      const publishedStaff = publishedSchedules.find((s) => s.id === activeTargetStaffId);
      const pubEntry = publishedStaff?.days[day.key];
      const isCurrentStaffWorking = Boolean(pubEntry?.working);
      const currentStaffResolvedGroup =
        publishedStaff && pubEntry
          ? resolveDayAssignment(publishedStaff, pubEntry).group
          : null;

      return {
        ...day,
        weekIso: selectedWeekIso,
        date: dayDate,
        dateIso: dayIso,
        dateFormatted: formatShortDate(dayDate),
        cells: evaluated.cells,
        floatingAssignments: evaluated.floatingAssignments,
        kitchenCell,
        isCurrentStaffWorking,
        currentStaffResolvedGroup,
      };
    });
  }, [
    publishedSchedules,
    selectedWeekSunday,
    selectedWeekIso,
    parentDuties,
    parentShiftRules,
    activeTargetStaffId,
  ]);

  const monthWeeksCoverage = useMemo(() => {
    const year = selectedMonthCursor.getFullYear();
    const monthIdx = selectedMonthCursor.getMonth();
    const sundays = getWeekSundaysForMonth(year, monthIdx);

    return sundays.map((sunday) => {
      const wIso = toIsoDate(sunday);
      const weekSchedules =
        wIso === selectedWeekIso ? publishedSchedules : loadWeekSchedulesFromStorage(wIso);

      const days = DAYS.map((day, idx) => {
        const dDate = addDays(sunday, idx);
        const dIso = toIsoDate(dDate);
        const isSunToThu = day.key !== 'fri';

        const evaluated = evaluateDayCoverage(
          weekSchedules,
          wIso,
          day.key,
          day.standardStart,
          day.standardEnd,
          parentDuties,
          parentShiftRules
        );

        const kitchenDuty = parentDuties.find(
          (pd) =>
            pd.kind === 'kitchen_duty' &&
            pd.dateIso === dIso &&
            pd.status !== 'rejected'
        );

        const kitchenCell: KitchenDutyDayCell = {
          dutyId: kitchenDuty?.id ?? `duty-kitchen-auto-${dIso}`,
          dateIso: dIso,
          dateFormatted: formatShortDate(dDate),
          dayKey: day.key,
          dayLabel: day.label,
          hoursLabel: `${day.standardStart}–${day.standardEnd}`,
          assignedParentName: normalizePersonName(kitchenDuty?.assignedParentFullName),
          isSunToThu,
        };

        return {
          ...day,
          weekIso: wIso,
          date: dDate,
          dateIso: dIso,
          dateFormatted: formatShortDate(dDate),
          cells: evaluated.cells,
          kitchenCell,
        };
      });

      return {
        weekSunday: sunday,
        weekIso: wIso,
        rangeLabel: formatFullDateRange(sunday),
        days,
      };
    });
  }, [
    selectedMonthCursor,
    selectedWeekIso,
    publishedSchedules,
    parentDuties,
    parentShiftRules,
  ]);

  useEffect(() => {
    if (!onShortageStatsChange) return;

    const currentWeekSchedules =
      baseCurrentWeekIso === selectedWeekIso
        ? publishedSchedules
        : loadWeekSchedulesFromStorage(baseCurrentWeekIso);
    const nextWeekSchedules =
      upcomingWeekIso === selectedWeekIso
        ? publishedSchedules
        : loadWeekSchedulesFromStorage(upcomingWeekIso);

    const currentSummary = summarizeStaffShortagesForWeek(
      currentWeekSchedules,
      baseCurrentWeekSunday,
      parentDuties,
      parentShiftRules
    );
    const nextSummary = summarizeStaffShortagesForWeek(
      nextWeekSchedules,
      upcomingWeekSunday,
      parentDuties,
      parentShiftRules
    );

    onShortageStatsChange({
      currentWeekShortages: currentSummary.shortagesCount,
      currentWeekOpenedForParents: currentSummary.openedForParentsCount,
      nextWeekShortages: nextSummary.shortagesCount,
      nextWeekOpenedForParents: nextSummary.openedForParentsCount,
      upcomingWeekShortages: nextSummary.shortagesCount,
      upcomingWeekOpenedForParents: nextSummary.openedForParentsCount,
    });
  }, [
    publishedSchedules,
    parentDuties,
    parentShiftRules,
    baseCurrentWeekIso,
    baseCurrentWeekSunday,
    upcomingWeekIso,
    upcomingWeekSunday,
    selectedWeekIso,
    onShortageStatsChange,
  ]);

  const { shortageAlertsCount, surplusAlertsCount } = useMemo(() => {
    let shortageCount = 0;
    let surplusCount = 0;
    const sourceDays =
      coverageViewMode === 'weekly'
        ? weeklyCoverage
        : monthWeeksCoverage.flatMap((mw) => mw.days);

    for (const day of sourceDays) {
      for (const cell of day.cells) {
        shortageCount += cell.hourlyShortageAlerts.length;
        surplusCount += cell.hourlySurplusAlerts.length;
      }
      const hasOpenFridayKitchen =
        day.key === 'fri' &&
        parentDuties.some(
          (pd) =>
            pd.kind === 'kitchen_duty' &&
            pd.dateIso === day.dateIso &&
            pd.status !== 'rejected' &&
            !normalizePersonName(pd.assignedParentFullName)
        );
      if (
        canViewOrSignupKitchen &&
        !day.kitchenCell.assignedParentName &&
        (day.kitchenCell.isSunToThu || hasOpenFridayKitchen)
      ) {
        shortageCount += 1;
      }
    }

    return { shortageAlertsCount: shortageCount, surplusAlertsCount: surplusCount };
  }, [
    weeklyCoverage,
    monthWeeksCoverage,
    coverageViewMode,
    canViewOrSignupKitchen,
    parentDuties,
  ]);

  function handleAddStandingRule(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageAllStaff) return;

    const cleanStart = ruleStartTime.trim() || '07:30';
    const cleanEnd = ruleEndTime.trim() || '16:00';
    const dayMeta = DAYS.find((d) => d.key === ruleDayKey);

    const newRule: ParentShiftStandingRule = {
      id: `rule-${Date.now()}`,
      group: ruleGroup,
      dayKey: ruleDayKey,
      startTime: cleanStart,
      endTime: cleanEnd,
      notes: ruleNotes.trim() || undefined,
    };

    setParentShiftRules((prev) => [newRule, ...prev]);
    setRuleNotes('');
    setSubmitBanner(
      `נוסף כלל קבוע להשתבצות הורים: יום ${dayMeta?.label ?? ''} • ${
        GROUPS[ruleGroup].label
      } (${cleanStart}–${cleanEnd}).`
    );
  }

  function handleDeleteStandingRule(ruleId: string) {
    if (!canManageAllStaff) return;
    setParentShiftRules((prev) => prev.filter((r) => r.id !== ruleId));
    setSubmitBanner('הכלל הקבוע להשתבצות הורים הוסר.');
  }

  function handleToggleFridayKitchenForParent(
    dayKey: DayKey,
    dayLabel: string,
    dayIso: string,
    dayFormatted: string,
    startTime: string,
    endTime: string
  ) {
    if (!canManageAllStaff) return;

    const existingIdx = parentDuties.findIndex(
      (pd) =>
        pd.kind === 'kitchen_duty' &&
        pd.dateIso === dayIso &&
        pd.status !== 'rejected'
    );

    if (existingIdx >= 0) {
      const target = parentDuties[existingIdx];
      if (normalizePersonName(target.assignedParentFullName)) return;
      const next = [...parentDuties];
      next.splice(existingIdx, 1);
      setParentDuties(next);
      return;
    }

    const fridayKitchenDuty: ParentVolunteerDuty = {
      id: `duty-kitchen-fri-${dayIso}`,
      source: 'kitchen_duty',
      kind: 'kitchen_duty',
      title: `תורן מטבח (הורה) — יום ${dayLabel} (${dayFormatted})`,
      scheduleKind: 'dated',
      weekStartIso: selectedWeekIso,
      dayKey,
      dayLabel,
      dateIso: dayIso,
      startTime,
      endTime,
      notes: 'תורן מטבח מיוחד ליום שישי',
      status: 'open',
      assignedParentFullName: '',
      createdAtIso: new Date().toISOString(),
    };

    setParentDuties([fridayKitchenDuty, ...parentDuties]);
  }

  function handleToggleOpenShiftForParent(
    cell: GroupCoverageCell,
    dayLabel: string,
    dayKey: DayKey,
    dayIso: string,
    reason: string
  ) {
    if (!canManageAllStaff) return;

    const existingIdx = parentDuties.findIndex(
      (pd) =>
        pd.kind === 'group_shift' &&
        pd.weekStartIso === selectedWeekIso &&
        pd.dayKey === dayKey &&
        pd.group === cell.group &&
        pd.status !== 'rejected'
    );

    if (existingIdx >= 0) {
      const next = [...parentDuties];
      next.splice(existingIdx, 1);
      setParentDuties(next);
      return;
    }

    const ruleHint = cell.isStandingRuleOpened
      ? `כלל קבוע: ${cell.standingRuleWindows.join(', ')}`
      : '';
    const notesText = [ruleHint, reason].filter(Boolean).join(' | ');

    const newDuty: ParentVolunteerDuty = {
      id: cell.slotKey,
      source: 'shift_request',
      kind: 'group_shift',
      title: `הורה למשמרת ${cell.groupLabel} — יום ${dayLabel} (${formatShortDate(
        new Date(`${dayIso}T12:00:00`)
      )})`,
      scheduleKind: 'dated',
      weekStartIso: selectedWeekIso,
      dayKey,
      dayLabel,
      group: cell.group,
      dateIso: dayIso,
      startTime: cell.dayStart,
      endTime: cell.dayEnd,
      notes: notesText || undefined,
      status: 'open',
      assignedParentFullName: '',
      createdAtIso: new Date().toISOString(),
    };

    setParentDuties([newDuty, ...parentDuties]);
  }

  function handleAddStaffMember(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageAllStaff || !newStaffName.trim()) return;

    const created: StaffMemberSchedule = {
      id: `st-${Date.now()}`,
      staffName: newStaffName.trim(),
      roleTitle: newStaffRoleTitle.trim() || 'צוות חינוכי',
      group: newStaffGroup,
      isFloating: newStaffIsFloating,
      floatingAssignment: newStaffIsFloating ? newStaffFloatingMode : 'auto',
      submittedForNextWeek: false,
      days: buildDaysMap(ALL_WEEK_DAYS),
    };

    setDraftSchedules((prev) => [...prev, created]);
    setSelectedStaffId(created.id);
    setNewStaffName('');
    setNewStaffIsFloating(false);
    setNewStaffFloatingMode('auto');
    setIsAddStaffOpen(false);
    setSubmitBanner(
      `נוספה טיוטה עבור ${created.staffName} — לחץ על "שלח לו"ז" כדי לפרסם ולשמור.`
    );
  }

  function handleDeleteStaffMember(staffId: string) {
    if (!canManageAllStaff) return;
    setDraftSchedules((prev) => {
      const next = prev.filter((st) => st.id !== staffId);
      if (selectedStaffId === staffId) {
        setSelectedStaffId(next[0]?.id ?? '');
      }
      return next;
    });
    setSubmitBanner('הוסר/ה מהטיוטה — לחץ על "שלח לו"ז" לעדכון הלוח.');
  }

  function handleUpdateStaffAssignment(
    staffId: string,
    patch: Partial<Pick<StaffMemberSchedule, 'group' | 'isFloating' | 'floatingAssignment'>>
  ) {
    if (!canManageAllStaff) return;
    setDraftSchedules((prev) =>
      prev.map((st) => (st.id === staffId ? { ...st, ...patch } : st))
    );
  }

  function handleChangeDayAssignment(
    staffId: string,
    dayKey: DayKey,
    dayAssignment: DayAssignmentOverride
  ) {
    if (!canManageAllStaff) return;
    setDraftSchedules((prev) =>
      prev.map((st) => {
        if (st.id !== staffId) return st;
        const currentDay = st.days[dayKey];
        return {
          ...st,
          days: {
            ...st.days,
            [dayKey]: {
              ...currentDay,
              working: true,
              dayAssignment,
            },
          },
        };
      })
    );
  }

  function handleToggleWorkingDay(staffId: string, dayKey: DayKey) {
    if (!canManageAllStaff && staffId !== selfStaffId) return;
    setDraftSchedules((prev) =>
      prev.map((st) => {
        if (st.id !== staffId) return st;
        const currentDay = st.days[dayKey];
        const nextWorking = !currentDay.working;
        return {
          ...st,
          days: {
            ...st.days,
            [dayKey]: {
              ...currentDay,
              working: nextWorking,
              lateArrivalTime: nextWorking ? currentDay.lateArrivalTime : '',
              earlyLeaveTime: nextWorking ? currentDay.earlyLeaveTime : '',
            },
          },
        };
      })
    );
  }

  function handleChangeLateArrival(staffId: string, dayKey: DayKey, lateArrivalTime: string) {
    if (!canManageAllStaff && staffId !== selfStaffId) return;
    setDraftSchedules((prev) =>
      prev.map((st) => {
        if (st.id !== staffId) return st;
        const currentDay = st.days[dayKey];
        return {
          ...st,
          days: {
            ...st.days,
            [dayKey]: {
              ...currentDay,
              working: true,
              lateArrivalTime,
            },
          },
        };
      })
    );
  }

  function handleChangeEarlyLeave(staffId: string, dayKey: DayKey, earlyLeaveTime: string) {
    if (!canManageAllStaff && staffId !== selfStaffId) return;
    setDraftSchedules((prev) =>
      prev.map((st) => {
        if (st.id !== staffId) return st;
        const currentDay = st.days[dayKey];
        return {
          ...st,
          days: {
            ...st.days,
            [dayKey]: {
              ...currentDay,
              working: true,
              earlyLeaveTime,
            },
          },
        };
      })
    );
  }

  function handleChangeDayNote(staffId: string, dayKey: DayKey, note: string) {
    if (!canManageAllStaff && staffId !== selfStaffId) return;
    setDraftSchedules((prev) =>
      prev.map((st) => {
        if (st.id !== staffId) return st;
        const currentDay = st.days[dayKey];
        return {
          ...st,
          days: {
            ...st.days,
            [dayKey]: {
              ...currentDay,
              note,
            },
          },
        };
      })
    );
  }

  function handleSubmitStaffSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!currentEditingStaff) return;
    if (!canManageAllStaff && currentEditingStaff.id !== selfStaffId) return;

    const publishedList = draftSchedules.map((st) =>
      st.id === currentEditingStaff.id ? { ...st, submittedForNextWeek: true } : st
    );
    setDraftSchedules(publishedList);
    setPublishedSchedules(publishedList);
    setStaffSchedules(publishedList);
    saveWeekSchedulesToStorage(selectedWeekIso, publishedList);
    setSubmitBanner(
      `לו"ז העבודה של ${currentEditingStaff.staffName} עבור השבוע שמתאריך ${weekDateRangeLabel} נשלח, נשמר ועודכן בלוח השיבוצים.`
    );
  }

  function handleToggleTargetWeekCheckbox(weekIso: string) {
    setSelectedTargetWeekIsos((prev) =>
      prev.includes(weekIso) ? prev.filter((w) => w !== weekIso) : [...prev, weekIso]
    );
  }

  function handleSelectAllFutureWeeks() {
    setSelectedTargetWeekIsos(futureSelectableWeeks.map((w) => w.weekIso));
  }

  function handleApplySameScheduleToSelectedWeeks() {
    if (!currentEditingStaff) return;
    if (!canManageAllStaff && currentEditingStaff.id !== selfStaffId) return;
    if (selectedTargetWeekIsos.length === 0) return;

    const sourceStaffInCurrentWeek =
      draftSchedules.find((s) => s.id === currentEditingStaff.id) ?? currentEditingStaff;

    const clonedDaysMap = {} as Record<DayKey, DayScheduleEntry>;
    for (const d of DAYS) {
      clonedDaysMap[d.key] = { ...sourceStaffInCurrentWeek.days[d.key] };
    }

    const updatedSourceList = draftSchedules.map((st) =>
      st.id === sourceStaffInCurrentWeek.id ? { ...st, submittedForNextWeek: true } : st
    );
    setDraftSchedules(updatedSourceList);
    setPublishedSchedules(updatedSourceList);
    setStaffSchedules(updatedSourceList);
    saveWeekSchedulesToStorage(selectedWeekIso, updatedSourceList);

    const appliedRanges: string[] = [];

    for (const targetIso of selectedTargetWeekIsos) {
      if (targetIso === selectedWeekIso) continue;
      const targetList = loadWeekSchedulesFromStorage(targetIso);
      const existsInTarget = targetList.some((s) => s.id === sourceStaffInCurrentWeek.id);

      const nextTargetList = existsInTarget
        ? targetList.map((s) =>
            s.id === sourceStaffInCurrentWeek.id
              ? {
                  ...s,
                  group: sourceStaffInCurrentWeek.group,
                  isFloating: sourceStaffInCurrentWeek.isFloating,
                  floatingAssignment: sourceStaffInCurrentWeek.floatingAssignment,
                  submittedForNextWeek: true,
                  days: { ...clonedDaysMap },
                }
              : s
          )
        : [
            ...targetList,
            {
              ...sourceStaffInCurrentWeek,
              submittedForNextWeek: true,
              days: { ...clonedDaysMap },
            },
          ];

      saveWeekSchedulesToStorage(targetIso, nextTargetList);
      const wMeta = futureSelectableWeeks.find((fw) => fw.weekIso === targetIso);
      appliedRanges.push(wMeta ? wMeta.rangeLabel : targetIso);
    }

    setIsCopyPickerOpen(false);
    setSubmitBanner(
      `השיבוץ של ${sourceStaffInCurrentWeek.staffName} הועתק, נשמר ועודכן לשבועות הבאים: ${appliedRanges.join(
        ' | '
      )}.`
    );
  }

  function selectSpecificWeek(targetSunday: Date) {
    const clean = startOfDay(targetSunday);
    if (isParentGuest) {
      if (clean < baseCurrentWeekSunday) {
        setSelectedWeekSunday(baseCurrentWeekSunday);
        return;
      }
      if (clean > maxParentAllowedSunday) {
        setSelectedWeekSunday(maxParentAllowedSunday);
        return;
      }
    }
    setSelectedWeekSunday(clean);
    setSelectedMonthCursor(new Date(clean.getFullYear(), clean.getMonth(), 1));
    setActiveSignupKey(null);
    setSubmitBanner(null);
  }

  function shiftSelectedWeek(deltaWeeks: number) {
    selectSpecificWeek(addDays(selectedWeekSunday, deltaWeeks * 7));
  }

  const canGoPrevWeek = !isParentGuest || selectedWeekSunday > baseCurrentWeekSunday;
  const canGoNextWeek = !isParentGuest || selectedWeekSunday < maxParentAllowedSunday;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
            <Calendar className="w-3.5 h-3.5" />
            <span>
              {isParentGuest
                ? 'לוח שיבוצים להורים • השבוע הנוכחי + עד 4 שבועות קדימה'
                : 'שיבוץ ודפדוף פתוחים לכל השבועות קדימה • מסונכרן ללוח השנה'}
            </span>
          </div>
          <div className="text-base sm:text-lg font-bold text-slate-900">
            השבוע שמתאריך {weekDateRangeLabel}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canGoPrevWeek}
            onClick={() => shiftSelectedWeek(-1)}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              canGoPrevWeek
                ? 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 cursor-pointer'
                : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
            <span>שבוע קודם</span>
          </button>

          {isParentGuest ? (
            <div className="flex flex-wrap items-center gap-1">
              {[0, 1, 2, 3, 4].map((wOffset) => {
                const targetSun = addDays(baseCurrentWeekSunday, wOffset * 7);
                const isSelected = toIsoDate(targetSun) === selectedWeekIso;
                return (
                  <button
                    key={wOffset}
                    type="button"
                    onClick={() => selectSpecificWeek(targetSun)}
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                      isSelected
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {wOffset === 0 ? 'השבוע' : `+${wOffset}`}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => selectSpecificWeek(baseCurrentWeekSunday)}
                className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
              >
                השבוע הנוכחי
              </button>

              <button
                type="button"
                onClick={() => selectSpecificWeek(upcomingWeekSunday)}
                className="rounded-xl border border-teal-300 bg-teal-50/70 hover:bg-teal-100/70 px-3 py-1.5 text-xs font-semibold text-teal-900 cursor-pointer"
              >
                השבוע הבא
              </button>

              {[2, 3, 4].map((wOffset) => {
                const targetSun = addDays(baseCurrentWeekSunday, wOffset * 7);
                const isSelected = toIsoDate(targetSun) === selectedWeekIso;
                return (
                  <button
                    key={wOffset}
                    type="button"
                    onClick={() => selectSpecificWeek(targetSun)}
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                      isSelected
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    +{wOffset}
                  </button>
                );
              })}
            </>
          )}

          <button
            type="button"
            disabled={!canGoNextWeek}
            onClick={() => shiftSelectedWeek(1)}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              canGoNextWeek
                ? 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 cursor-pointer'
                : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <span>שבוע הבא</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {(isParentGuest || canViewCoverageMatrix) && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold">
                {coverageViewMode === 'weekly' || isParentGuest
                  ? `לוח שיבוצים — השבוע שמתאריך ${weekDateRangeLabel}`
                  : `סטטוס איוש חודשי — ${
                      HEBREW_MONTHS[selectedMonthCursor.getMonth()]
                    } ${selectedMonthCursor.getFullYear()}`}
              </h3>
              <p className="text-xs text-slate-500">
                {isParentGuest
                  ? '6 ימי השבוע • תורן מטבח ומשמרות קבוצה שפתוחות להורים (כולל כללים קבועים).'
                  : `תצוגה פעילה ל${roleLabel} • תינוקיה: 2 | פעוטות: 3 | בוגרים: 2`}
              </p>
            </div>

            {!isParentGuest && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setCoverageViewMode('weekly')}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      coverageViewMode === 'weekly'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>שבועי</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoverageViewMode('monthly')}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      coverageViewMode === 'monthly'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <CalendarRange className="w-3.5 h-3.5" />
                    <span>חודשי</span>
                  </button>
                </div>

                {shortageAlertsCount === 0 && surplusAlertsCount === 0 ? (
                  <span className="text-xs px-3 py-1 rounded-full font-semibold border bg-emerald-50 text-emerald-800 border-emerald-200">
                    מאויש בדיוק
                  </span>
                ) : (
                  <>
                    {shortageAlertsCount > 0 && (
                      <span className="text-xs px-3 py-1 rounded-full font-semibold border bg-rose-50 text-rose-800 border-rose-200">
                        {shortageAlertsCount} התראות חוסר
                      </span>
                    )}
                    {surplusAlertsCount > 0 && (
                      <span className="text-xs px-3 py-1 rounded-full font-semibold border bg-purple-50 text-purple-800 border-purple-200">
                        {surplusAlertsCount} התראות עודף צוות
                      </span>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {!isParentGuest && coverageViewMode === 'monthly' && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedMonthCursor(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
                <span>חודש קודם</span>
              </button>

              <div className="text-xs sm:text-sm font-bold text-slate-900">
                {HEBREW_MONTHS[selectedMonthCursor.getMonth()]}{' '}
                {selectedMonthCursor.getFullYear()} ({monthWeeksCoverage.length} שבועות)
              </div>

              <button
                type="button"
                onClick={() =>
                  setSelectedMonthCursor(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                <span>חודש הבא</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          {isParentGuest || coverageViewMode === 'weekly' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {weeklyCoverage.map((day) => {
                const kitchenSignupKey = `kitchen-${day.dateIso}`;
                const isKitchenFormOpen = activeSignupKey === kitchenSignupKey;
                const linkedKitchenDuty = parentDuties.find(
                  (pd) =>
                    pd.kind === 'kitchen_duty' &&
                    pd.dateIso === day.dateIso &&
                    pd.status !== 'rejected'
                );
                const hasLinkedKitchenDuty = Boolean(linkedKitchenDuty);
                const kitchenDutyEnded = hasDatedDutyEnded(day.dateIso, linkedKitchenDuty?.endTime ?? day.standardEnd);
                const isKitchenOpenForParent =
                  !kitchenDutyEnded &&
                  !day.kitchenCell.assignedParentName &&
                  (day.kitchenCell.isSunToThu || hasLinkedKitchenDuty);
                const canRequestFridayKitchen =
                  canManageAllStaff &&
                  day.key === 'fri' &&
                  !day.kitchenCell.assignedParentName &&
                  !hasLinkedKitchenDuty;

                const publishedSelfStaff = publishedSchedules.find(
                  (s) => s.id === activeTargetStaffId
                );

                return (
                  <div
                    key={day.key}
                    className="rounded-2xl border border-slate-200 bg-slate-50/40 p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                        <div className="font-bold text-sm text-slate-900">
                          יום {day.label} ({day.dateFormatted})
                        </div>
                        <span className="text-[11px] font-medium text-slate-500">
                          {day.standardStart}–{day.standardEnd}
                        </span>
                      </div>

                      {isStaffView && publishedSelfStaff && !day.isCurrentStaffWorking && (
                        <div className="flex items-center justify-between gap-1.5 text-[11px] px-2.5 py-1 rounded-xl border bg-slate-100 text-slate-600 border-slate-300 font-semibold">
                          <span>{publishedSelfStaff.staffName}</span>
                          <span>יום חופש</span>
                        </div>
                      )}

                      {!isParentGuest && day.floatingAssignments.length > 0 && (
                        <div className="flex items-center gap-1.5 text-[11px] bg-teal-50 text-teal-900 border border-teal-200 px-2 py-1 rounded-lg">
                          <Shuffle className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            נייד:{' '}
                            {day.floatingAssignments
                              .map((a) => `${a.staffName}→${a.assignedGroupLabel}`)
                              .join(', ')}
                          </span>
                        </div>
                      )}

                      {canViewOrSignupKitchen && (
                        <div
                          className={`rounded-xl border px-2.5 py-2 text-xs space-y-1.5 ${
                            day.kitchenCell.assignedParentName
                              ? 'bg-emerald-50/70 border-emerald-200'
                              : isKitchenOpenForParent
                              ? 'bg-rose-50/80 border-rose-300'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Utensils
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isKitchenOpenForParent ? 'text-rose-800' : 'text-slate-700'
                                }`}
                              />
                              <span
                                className={`font-bold shrink-0 ${
                                  isKitchenOpenForParent ? 'text-rose-950' : 'text-slate-800'
                                }`}
                              >
                                מטבח:
                              </span>
                              {day.kitchenCell.assignedParentName ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-900 truncate">
                                  <UserCheck className="w-3 h-3 shrink-0" />
                                  <span className="truncate">
                                    {day.kitchenCell.assignedParentName}
                                  </span>
                                </span>
                              ) : kitchenDutyEnded ? (
                                <span className="text-slate-500 truncate">התורנות הסתיימה</span>
                              ) : isKitchenOpenForParent ? (
                                <span className="font-bold text-rose-900 truncate">
                                  חסר הורה • פנוי להורה
                                </span>
                              ) : (
                                <span className="text-slate-500 truncate">לפי צורך</span>
                              )}
                            </div>

                            {isKitchenOpenForParent && isParentGuest && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveSignupKey(
                                    isKitchenFormOpen ? null : kitchenSignupKey
                                  );
                                  setParentFirstName('');
                                  setParentLastName('');
                                }}
                                className="bg-teal-700 hover:bg-teal-800 text-white font-semibold px-2 py-0.5 rounded-md text-[11px] shrink-0 cursor-pointer"
                              >
                                {isKitchenFormOpen ? 'סגור' : 'הירשם'}
                              </button>
                            )}

                            {canManageAllStaff && day.kitchenCell.assignedParentName && (
                              <button
                                type="button"
                                onClick={() => onRejectDutyAssignment(day.kitchenCell.dutyId)}
                                className="text-slate-600 hover:text-rose-700 hover:underline text-[11px] shrink-0 cursor-pointer"
                              >
                                דחה
                              </button>
                            )}
                          </div>

                          {canRequestFridayKitchen && (
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleFridayKitchenForParent(
                                  day.key,
                                  day.label,
                                  day.dateIso,
                                  day.dateFormatted,
                                  day.standardStart,
                                  day.standardEnd
                                )
                              }
                              className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200/70 px-2 py-1 text-[11px] font-semibold text-slate-700 transition cursor-pointer"
                            >
                              <HeartHandshake className="w-3 h-3" />
                              <span>בקש הורה למטבח</span>
                            </button>
                          )}

                          {canManageAllStaff &&
                            day.key === 'fri' &&
                            hasLinkedKitchenDuty &&
                            !day.kitchenCell.assignedParentName && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleFridayKitchenForParent(
                                    day.key,
                                    day.label,
                                    day.dateIso,
                                    day.dateFormatted,
                                    day.standardStart,
                                    day.standardEnd
                                  )
                                }
                                className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200/70 px-2 py-1 text-[11px] font-semibold text-slate-700 transition cursor-pointer"
                              >
                                <HeartHandshake className="w-3 h-3" />
                                <span>פתוח להורה (בטל)</span>
                              </button>
                            )}

                          {isKitchenFormOpen && isKitchenOpenForParent && isParentGuest && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const first = parentFirstName.trim();
                                const last = parentLastName.trim();
                                if (!first || !last) return;
                                onParentSignupForSlot({
                                  slotKey: day.kitchenCell.dutyId,
                                  fullName: `${first} ${last}`,
                                  kind: 'kitchen_duty',
                                  title: `תורן מטבח (הורה) — יום ${day.label} (${day.dateFormatted})`,
                                  weekStartIso: selectedWeekIso,
                                  dayKey: day.key,
                                  dayLabel: day.label,
                                  dateIso: day.dateIso,
                                  startTime: day.standardStart,
                                  endTime: day.standardEnd,
                                });
                              }}
                              className="pt-1.5 border-t border-rose-200 space-y-1.5"
                            >
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  type="text"
                                  required
                                  placeholder="שם פרטי"
                                  value={parentFirstName}
                                  onChange={(e) => setParentFirstName(e.target.value)}
                                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px]"
                                />
                                <input
                                  type="text"
                                  required
                                  placeholder="שם משפחה"
                                  value={parentLastName}
                                  onChange={(e) => setParentLastName(e.target.value)}
                                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px]"
                                />
                              </div>
                              <button
                                type="submit"
                                disabled={signupPending}
                                className="w-full bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold py-1 rounded-md cursor-pointer"
                              >
                                אישור הרשמה למטבח
                              </button>
                            </form>
                          )}
                        </div>
                      )}

                      <div className="space-y-2">
                        {day.cells.map((cell) => {
                          const hasAnyShortage = cell.hourlyShortageAlerts.length > 0;
                          const canOpenForParentButton =
                            canManageAllStaff &&
                            (hasAnyShortage || cell.isStandingRuleOpened);

                          const isShiftFormOpen = activeSignupKey === cell.slotKey;
                          const linkedGroupDuty = parentDuties.find((duty) =>
                            duty.kind === 'group_shift' && duty.status !== 'rejected' &&
                            duty.weekStartIso === selectedWeekIso && duty.dayKey === day.key && duty.group === cell.group
                          );
                          const groupDutyEnded = hasDatedDutyEnded(
                            day.dateIso,
                            linkedGroupDuty?.endTime || cell.standingRuleWindows[0]?.split('–')[1] || cell.dayEnd
                          );
                          const canParentSignHere =
                            isParentGuest && !groupDutyEnded &&
                            cell.isOpenedForParent &&
                            !cell.assignedParentName;

                          const badgeClass =
                            cell.hasShortage
                              ? 'bg-rose-100 text-rose-900'
                              : cell.hasSurplus
                              ? 'bg-purple-100 text-purple-900'
                              : 'bg-emerald-100 text-emerald-900';

                          const shortageReason = hasAnyShortage
                            ? `חוסר בשעות (${cell.hourlyShortageAlerts
                                .map((a) => a.windowLabel)
                                .join(', ')})`
                            : cell.isStandingRuleOpened
                            ? `כלל קבוע (${cell.standingRuleWindows.join(', ')})`
                            : '';

                          return (
                            <div
                              key={cell.group}
                              className={`rounded-xl border p-2.5 text-xs space-y-1.5 bg-white ${
                                !isParentGuest && cell.hasShortage
                                  ? 'border-rose-300'
                                  : !isParentGuest && cell.hasSurplus
                                  ? 'border-purple-300'
                                  : isParentGuest && cell.isOpenedForParent
                                  ? 'border-rose-300'
                                  : 'border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-bold text-slate-900">{cell.groupLabel}</span>

                                <div className="flex items-center gap-1.5">
                                  {!isParentGuest && (
                                    <span
                                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${badgeClass}`}
                                    >
                                      {cell.totalEffectiveCount}/{cell.required}
                                    </span>
                                  )}

                                  {isParentGuest && groupDutyEnded && cell.isOpenedForParent && !cell.assignedParentName && (
                                    <span className="text-slate-500">המשמרת הסתיימה</span>
                                  )}
                                  {canParentSignHere && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveSignupKey(
                                          isShiftFormOpen ? null : cell.slotKey
                                        );
                                        setParentFirstName('');
                                        setParentLastName('');
                                      }}
                                      className="bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md cursor-pointer"
                                    >
                                      {isShiftFormOpen ? 'סגור' : 'הירשם'}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {cell.isStandingRuleOpened && !cell.assignedParentName && (
                                <div className="text-[11px] font-semibold text-teal-900 bg-teal-50 border border-teal-200 rounded-md px-2 py-0.5">
                                  כלל קבוע להורה: {cell.standingRuleWindows.join(', ')}
                                </div>
                              )}

                              <div className="text-[11px] text-slate-600 leading-snug">
                                {cell.workingNames.length > 0
                                  ? cell.workingNames.map((wName, idx) => {
                                      const isSelfName =
                                        isStaffView &&
                                        publishedSelfStaff &&
                                        wName.startsWith(publishedSelfStaff.staffName);
                                      return (
                                        <React.Fragment key={`${wName}-${idx}`}>
                                          {idx > 0 && ', '}
                                          {isSelfName ? (
                                            <span className="font-extrabold text-teal-950 bg-teal-100 px-1.5 py-0.5 rounded">
                                              {wName}
                                            </span>
                                          ) : (
                                            <span>{wName}</span>
                                          )}
                                        </React.Fragment>
                                      );
                                    })
                                  : 'אין צוות משובץ'}
                              </div>

                              {cell.assignedParentName && (
                                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1">
                                  <span>
                                    הורה: {cell.assignedParentName} ({cell.parentWindowLabel})
                                  </span>
                                  {canManageAllStaff && cell.linkedDutyId && (
                                    <button
                                      type="button"
                                      onClick={() => onRejectDutyAssignment(cell.linkedDutyId!)}
                                      className="text-slate-600 hover:text-rose-700 hover:underline cursor-pointer"
                                    >
                                      דחה
                                    </button>
                                  )}
                                </div>
                              )}

                              {canParentSignHere && isShiftFormOpen && (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    const first = parentFirstName.trim();
                                    const last = parentLastName.trim();
                                    if (!first || !last) return;
                                    onParentSignupForSlot({
                                      slotKey: cell.slotKey,
                                      fullName: `${first} ${last}`,
                                      kind: 'group_shift',
                                      title: `הורה למשמרת ${cell.groupLabel} — יום ${day.label} (${day.dateFormatted})`,
                                      weekStartIso: selectedWeekIso,
                                      dayKey: day.key,
                                      dayLabel: day.label,
                                      dateIso: day.dateIso,
                                      startTime:
                                        cell.standingRuleWindows[0]?.split('–')[0] ||
                                        cell.dayStart,
                                      endTime:
                                        cell.standingRuleWindows[0]?.split('–')[1] ||
                                        cell.dayEnd,
                                      group: cell.group,
                                    });
                                  }}
                                  className="pt-1 border-t border-rose-200 space-y-1.5"
                                >
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <input
                                      type="text"
                                      required
                                      placeholder="שם פרטי"
                                      value={parentFirstName}
                                      onChange={(e) => setParentFirstName(e.target.value)}
                                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px]"
                                    />
                                    <input
                                      type="text"
                                      required
                                      placeholder="שם משפחה"
                                      value={parentLastName}
                                      onChange={(e) => setParentLastName(e.target.value)}
                                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px]"
                                    />
                                  </div>
                                  <button
                                    type="submit"
                                    disabled={signupPending}
                                    className="w-full bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold py-1 rounded-md cursor-pointer"
                                  >
                                    אישור הרשמה
                                  </button>
                                </form>
                              )}

                              {!isParentGuest &&
                                cell.hourlySurplusAlerts.map((sur) => (
                                  <div
                                    key={`${cell.group}-${day.key}-sur-${sur.windowLabel}`}
                                    className="flex items-center gap-1 text-[11px] font-semibold text-purple-900 bg-purple-50 border border-purple-200 rounded-md px-2 py-1"
                                  >
                                    <Users className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      עודף {sur.surplus} ({sur.windowLabel}
                                      {sur.hasRedundantParent ? ' • חפיפת הורה' : ''})
                                    </span>
                                  </div>
                                ))}

                              {!isParentGuest &&
                                cell.hourlyShortageAlerts.map((al) => (
                                  <div
                                    key={`${cell.group}-${day.key}-short-${al.windowLabel}`}
                                    className="flex items-center gap-1 text-[11px] font-semibold text-rose-900 bg-rose-50 border border-rose-200 rounded-md px-2 py-1"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      חוסר {al.shortage} ({al.windowLabel} • {al.reasonLabel})
                                    </span>
                                  </div>
                                ))}

                              {canOpenForParentButton && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleOpenShiftForParent(
                                      cell,
                                      `${day.label} (${day.dateFormatted})`,
                                      day.key,
                                      day.dateIso,
                                      shortageReason
                                    )
                                  }
                                  className={`w-full inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                                    cell.linkedDutyId
                                      ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200/70'
                                      : cell.isStandingRuleOpened
                                      ? 'bg-teal-50 border-teal-200 text-teal-900 hover:bg-teal-100/70'
                                      : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  <HeartHandshake className="w-3 h-3" />
                                  <span>
                                    {cell.linkedDutyId
                                      ? 'פתוח להורה (בטל)'
                                      : cell.isStandingRuleOpened
                                      ? 'פתוח לפי כלל קבוע'
                                      : 'פתח לשיבוץ הורה'}
                                  </span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {monthWeeksCoverage.map((mw) => (
                <div
                  key={mw.weekIso}
                  className="rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm sm:text-base text-slate-900">
                      השבוע שמתאריך {mw.rangeLabel}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedWeekSunday(mw.weekSunday);
                        setCoverageViewMode('weekly');
                      }}
                      className="text-xs font-semibold text-teal-800 hover:underline cursor-pointer"
                    >
                      פתח שבוע זה ←
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {mw.days.map((d) => {
                      const dHasOpenFridayKitchen =
                        d.key === 'fri' &&
                        parentDuties.some(
                          (pd) =>
                            pd.kind === 'kitchen_duty' &&
                            pd.dateIso === d.dateIso &&
                            pd.status !== 'rejected' &&
                            !normalizePersonName(pd.assignedParentFullName)
                        );
                      const dKitchenUnfilled =
                        !d.kitchenCell.assignedParentName &&
                        (d.kitchenCell.isSunToThu || dHasOpenFridayKitchen);

                      return (
                        <div
                          key={d.key}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5"
                        >
                          <div className="text-xs font-bold text-slate-800">
                            יום {d.label} ({d.dateFormatted})
                          </div>

                          {canViewOrSignupKitchen && (
                            <div
                              className={`flex items-center justify-between text-[11px] rounded px-1.5 py-0.5 ${
                                dKitchenUnfilled ? 'bg-rose-50/80 border border-rose-200' : ''
                              }`}
                            >
                              <span
                                className={`inline-flex items-center gap-1 font-semibold ${
                                  dKitchenUnfilled ? 'text-rose-950' : 'text-slate-700'
                                }`}
                              >
                                <Utensils
                                  className={`w-3 h-3 ${
                                    dKitchenUnfilled ? 'text-rose-800' : 'text-slate-600'
                                  }`}
                                />
                                <span>מטבח</span>
                              </span>
                              {d.kitchenCell.assignedParentName ? (
                                <span className="font-semibold text-emerald-900 bg-emerald-100 px-1.5 py-0.5 rounded">
                                  {d.kitchenCell.assignedParentName}
                                </span>
                              ) : dKitchenUnfilled ? (
                                <span className="font-bold text-rose-900 bg-rose-100 px-1.5 py-0.5 rounded">
                                  חסר הורה
                                </span>
                              ) : (
                                <span className="text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded">
                                  לפי צורך
                                </span>
                              )}
                            </div>
                          )}

                          {d.cells.map((c) => (
                            <div
                              key={c.group}
                              className="flex items-center justify-between text-[11px]"
                            >
                              <span className="text-slate-700">{c.groupLabel}</span>
                              <span
                                className={`font-bold px-1.5 py-0.5 rounded ${
                                  c.hasShortage
                                    ? 'bg-rose-100 text-rose-900'
                                    : c.hasSurplus
                                    ? 'bg-purple-100 text-purple-900'
                                    : 'bg-emerald-100 text-emerald-900'
                                }`}
                              >
                                {c.totalEffectiveCount}/{c.required}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!isParentGuest && (
        <form
          onSubmit={handleSubmitStaffSchedule}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">
                  שינוי שיבוצים והגשת לו&quot;ז עבודה שבועי — השבוע שמתאריך {weekDateRangeLabel}
                </h2>
                {hasUnsavedDraftChanges && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300">
                    טיוטה שלא נשלחה עדיין
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                שינויים נשמרים כטיוטה בזמן העריכה ומועברים ללוח השיבוצים רק בלחיצה על &quot;שלח
                לו&quot;ז&quot;.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-semibold text-slate-700">שבוע לעריכה ושליחה:</label>
              <button
                type="button"
                onClick={() => shiftSelectedWeek(-1)}
                className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 p-1.5 text-slate-800 cursor-pointer"
                title="שבוע קודם"
                aria-label="שבוע קודם"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <select
                value={selectedWeekIso}
                onChange={(e) => {
                  const found = editableWeekOptions.find((w) => w.weekIso === e.target.value);
                  if (found) {
                    selectSpecificWeek(found.sunday);
                  }
                }}
                className="rounded-xl border border-teal-400 bg-teal-50/60 px-3 py-1.5 text-xs font-bold text-teal-950"
              >
                {editableWeekOptions.map((w) => (
                  <option key={w.weekIso} value={w.weekIso}>
                    {w.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => shiftSelectedWeek(1)}
                className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 p-1.5 text-slate-800 cursor-pointer"
                title="שבוע הבא"
                aria-label="שבוע הבא"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>

          {currentEditingStaff && (
            <div className="flex flex-wrap items-center gap-2">
              {canManageAllStaff ? (
                <>
                  <label className="text-xs font-medium text-slate-600">איש/אשת צוות:</label>
                  <select
                    value={currentEditingStaff.id}
                    onChange={(e) => {
                      setSelectedStaffId(e.target.value);
                      setSubmitBanner(null);
                    }}
                    className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-semibold"
                  >
                    {draftSchedules.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.staffName} ({st.isFloating ? 'נייד' : GROUPS[st.group].label})
                      </option>
                    ))}
                  </select>

                  <select
                    value={currentEditingStaff.group}
                    onChange={(e) =>
                      handleUpdateStaffAssignment(currentEditingStaff.id, {
                        group: e.target.value as GroupKey,
                      })
                    }
                    className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-semibold"
                  >
                    {GROUP_KEYS.map((g) => (
                      <option key={g} value={g}>
                        ברירת מחדל: {GROUPS[g].label} ({GROUPS[g].required})
                      </option>
                    ))}
                  </select>

                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 px-2.5 py-1.5 rounded-xl border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentEditingStaff.isFloating}
                      onChange={(e) =>
                        handleUpdateStaffAssignment(currentEditingStaff.id, {
                          isFloating: e.target.checked,
                          floatingAssignment: e.target.checked
                            ? currentEditingStaff.floatingAssignment
                            : 'auto',
                        })
                      }
                      className="w-3.5 h-3.5 accent-teal-700 cursor-pointer"
                    />
                    <span>נייד בין קבוצות</span>
                  </label>

                  {currentEditingStaff.isFloating && (
                    <select
                      value={currentEditingStaff.floatingAssignment}
                      onChange={(e) =>
                        handleUpdateStaffAssignment(currentEditingStaff.id, {
                          floatingAssignment: e.target.value as FloatingAssignmentMode,
                        })
                      }
                      className="rounded-xl border border-teal-300 bg-teal-50/60 px-3 py-1.5 text-xs font-semibold text-teal-950"
                    >
                      <option value="auto">שיבוץ נייד: אוטומטי לפי חוסר</option>
                      {GROUP_KEYS.map((g) => (
                        <option key={g} value={g}>
                          שיבוץ נייד: {GROUPS[g].label}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              ) : (
                <span className="text-xs px-3 py-1.5 rounded-xl bg-teal-50 text-teal-950 font-bold border border-teal-300">
                  גננת מחוברת: {currentEditingStaff.staffName} •{' '}
                  {getStaffGroupLabel(currentEditingStaff)}
                </span>
              )}
            </div>
          )}

          {submitBanner && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-medium text-emerald-800">
              {submitBanner}
            </div>
          )}

          {currentEditingStaff && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {weeklyCoverage.map((day) => {
                  const entry = currentEditingStaff.days[day.key];
                  const dayAssignmentValue = entry.dayAssignment ?? 'default';

                  return (
                    <div
                      key={day.key}
                      className={`rounded-xl border p-3.5 space-y-2.5 transition ${
                        entry.working
                          ? 'bg-white border-teal-300'
                          : 'bg-slate-50 border-slate-200 opacity-85'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer font-bold text-sm">
                          <input
                            type="checkbox"
                            checked={entry.working}
                            onChange={() =>
                              handleToggleWorkingDay(currentEditingStaff.id, day.key)
                            }
                            className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                          />
                          <span>
                            יום {day.label} ({day.dateFormatted})
                          </span>
                        </label>
                        <span className="text-[11px] text-slate-500">
                          {day.standardStart}–{day.standardEnd}
                        </span>
                      </div>

                      {entry.working ? (
                        <div className="space-y-2 pt-1 border-t border-slate-100">
                          {canManageAllStaff && (
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-xs text-slate-600 shrink-0">
                                שיבוץ ביום זה:
                              </label>
                              <select
                                value={dayAssignmentValue}
                                onChange={(e) =>
                                  handleChangeDayAssignment(
                                    currentEditingStaff.id,
                                    day.key,
                                    e.target.value as DayAssignmentOverride
                                  )
                                }
                                className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-medium max-w-[185px]"
                              >
                                <option value="default">
                                  ברירת מחדל (
                                  {currentEditingStaff.isFloating
                                    ? currentEditingStaff.floatingAssignment === 'auto'
                                      ? 'נייד אוטומטי'
                                      : GROUPS[currentEditingStaff.floatingAssignment].label
                                    : GROUPS[currentEditingStaff.group].label}
                                  )
                                </option>
                                <option value="floating_auto">נייד באותו יום (אוטומטי)</option>
                                {GROUP_KEYS.map((g) => (
                                  <option key={g} value={g}>
                                    קבוצה: {GROUPS[g].label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs text-slate-600 shrink-0">
                              הגעה מאוחרת:
                            </label>
                            <QuarterTimeSelect
                              value={entry.lateArrivalTime}
                              onChange={(val) =>
                                handleChangeLateArrival(currentEditingStaff.id, day.key, val)
                              }
                              allowEmpty
                              emptyLabel="ללא"
                              defaultHour="07"
                              defaultMinute="30"
                              ariaLabel="הגעה מאוחרת"
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs text-slate-600 shrink-0">
                              יציאה מוקדמת:
                            </label>
                            <QuarterTimeSelect
                              value={entry.earlyLeaveTime}
                              onChange={(val) =>
                                handleChangeEarlyLeave(currentEditingStaff.id, day.key, val)
                              }
                              allowEmpty
                              emptyLabel="ללא"
                              defaultHour="15"
                              defaultMinute="00"
                              ariaLabel="יציאה מוקדמת"
                            />
                          </div>

                          <input
                            type="text"
                            placeholder="הערה (הגעה מאוחרת / יציאה מוקדמת)"
                            value={entry.note}
                            onChange={(e) =>
                              handleChangeDayNote(currentEditingStaff.id, day.key, e.target.value)
                            }
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500 pt-1 border-t border-slate-100">
                          יום חופש / לא עובד/ת
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsCopyPickerOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 hover:bg-teal-100 text-teal-950 text-xs sm:text-sm font-semibold px-3.5 py-2 transition cursor-pointer"
                >
                  <CopyCheck className="w-4 h-4" />
                  <span>שלח שיבוץ זהה לשבועות הבאים</span>
                </button>

                <button
                  type="submit"
                  className="bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium px-4 py-2 rounded-xl transition cursor-pointer"
                >
                  שלח לו&quot;ז של {currentEditingStaff.staffName} (השבוע שמתאריך {weekDateRangeLabel}
                  )
                </button>
              </div>

              {isCopyPickerOpen && (
                <div className="rounded-2xl border border-teal-300 bg-teal-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-teal-950">
                      <CheckSquare className="w-4 h-4 text-teal-700" />
                      <span>
                        בחר לאיזה שבועות להעתיק את השיבוץ של {currentEditingStaff.staffName}:
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={handleSelectAllFutureWeeks}
                        className="font-bold text-teal-900 bg-teal-100 hover:bg-teal-200/80 border border-teal-300 px-2.5 py-1 rounded-lg cursor-pointer"
                      >
                        סמן הכל
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedTargetWeekIsos(
                            futureSelectableWeeks.slice(0, 4).map((w) => w.weekIso)
                          )
                        }
                        className="text-teal-800 font-semibold hover:underline cursor-pointer"
                      >
                        4 שבועות קרובים
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedTargetWeekIsos([])}
                        className="text-slate-600 hover:underline cursor-pointer"
                      >
                        נקה סימון
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {futureSelectableWeeks.map((fw) => {
                      const checked = selectedTargetWeekIsos.includes(fw.weekIso);
                      return (
                        <label
                          key={fw.weekIso}
                          className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs cursor-pointer transition ${
                            checked
                              ? 'bg-white border-teal-600 font-bold text-teal-950 shadow-2xs'
                              : 'bg-white/70 border-slate-200 text-slate-700 hover:bg-white'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleTargetWeekCheckbox(fw.weekIso)}
                            className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                          />
                          <span>
                            +{fw.offset}: {fw.rangeLabel}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsCopyPickerOpen(false)}
                      className="text-xs font-semibold text-slate-600 hover:underline px-3 py-1.5 cursor-pointer"
                    >
                      ביטול
                    </button>
                    <button
                      type="button"
                      disabled={selectedTargetWeekIsos.length === 0}
                      onClick={handleApplySameScheduleToSelectedWeeks}
                      className={`text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl transition ${
                        selectedTargetWeekIsos.length > 0
                          ? 'bg-teal-700 hover:bg-teal-800 text-white cursor-pointer'
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      אשר והחל על {selectedTargetWeekIsos.length} שבועות נבחרים
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </form>
      )}

      {canManageAllStaff && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Repeat className="w-5 h-5 text-teal-700 shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                כללים קבועים להשתבצות הורים במשמרות קבוצה
              </h2>
              <p className="text-xs text-slate-500">
                הגדר ימים ושעות קבועים שבהם קבוצה תמיד פתוחה להשתבצות הורים (ברירת מחדל 07:30,
                קפיצות 15 דקות).
              </p>
            </div>
          </div>

          <form
            onSubmit={handleAddStandingRule}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">קבוצה</label>
              <select
                value={ruleGroup}
                onChange={(e) => setRuleGroup(e.target.value as GroupKey)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {GROUP_KEYS.map((g) => (
                  <option key={g} value={g}>
                    {GROUPS[g].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">יום בשבוע</label>
              <select
                value={ruleDayKey}
                onChange={(e) => {
                  const nextKey = e.target.value as DayKey;
                  setRuleDayKey(nextKey);
                  const dMeta = DAYS.find((d) => d.key === nextKey);
                  if (dMeta) {
                    setRuleStartTime(normalizeQuarterTime(dMeta.standardStart));
                    setRuleEndTime(normalizeQuarterTime(dMeta.standardEnd));
                  }
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {DAYS.map((d) => (
                  <option key={d.key} value={d.key}>
                    יום {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">משעה</label>
              <QuarterTimeSelect
                value={ruleStartTime}
                onChange={setRuleStartTime}
                defaultHour="07"
                defaultMinute="30"
                ariaLabel="משעה"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">עד שעה</label>
              <QuarterTimeSelect
                value={ruleEndTime}
                onChange={setRuleEndTime}
                defaultHour="16"
                defaultMinute="00"
                ariaLabel="עד שעה"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                הערה (אופציונלי)
              </label>
              <input
                type="text"
                placeholder="למשל: חוג / קבלת שבת"
                value={ruleNotes}
                onChange={(e) => setRuleNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold px-4 py-2 rounded-xl transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>הוסף כלל קבוע</span>
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-600">
              כללים קבועים פעילים ({parentShiftRules.length}):
            </div>

            {parentShiftRules.length === 0 ? (
              <div className="text-xs text-slate-500">
                טרם הוגדרו כללים קבועים להשתבצות הורים במשמרות קבוצה.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {parentShiftRules.map((rule) => {
                  const dayLabel = DAYS.find((d) => d.key === rule.dayKey)?.label ?? rule.dayKey;
                  return (
                    <div
                      key={rule.id}
                      className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs text-teal-950"
                    >
                      <span className="font-bold">יום {dayLabel}</span>
                      <span>•</span>
                      <span className="font-semibold">{GROUPS[rule.group].label}</span>
                      <span>
                        ({rule.startTime}–{rule.endTime})
                      </span>
                      {rule.notes && <span className="text-teal-800">— {rule.notes}</span>}
                      <button
                        type="button"
                        onClick={() => handleDeleteStandingRule(rule.id)}
                        className="text-rose-700 hover:text-rose-900 p-0.5 rounded cursor-pointer"
                        title="מחק כלל קבוע"
                        aria-label="מחק כלל קבוע"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {canManageAllStaff && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold">הוספה וניהול של גננות ואנשי צוות</h2>
              <p className="text-xs text-slate-500">
                שינויים נכנסים לתוקף לאחר לחיצה על &quot;שלח לו&quot;ז&quot;.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsAddStaffOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium px-3.5 py-2 rounded-xl transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isAddStaffOpen ? 'סגור טופס הוספה' : 'הוסף גננת / איש צוות'}</span>
            </button>
          </div>

          {isAddStaffOpen && (
            <form
              onSubmit={handleAddStaffMember}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  שם גננת / איש צוות *
                </label>
                <input
                  type="text"
                  required
                  placeholder="למשל: רוני"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">תפקיד</label>
                <input
                  type="text"
                  placeholder="גננת / סייעת"
                  value={newStaffRoleTitle}
                  onChange={(e) => setNewStaffRoleTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  קבוצת ברירת מחדל
                </label>
                <select
                  value={newStaffGroup}
                  onChange={(e) => setNewStaffGroup(e.target.value as GroupKey)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {GROUP_KEYS.map((g) => (
                    <option key={g} value={g}>
                      {GROUPS[g].label} (נדרש {GROUPS[g].required})
                    </option>
                  ))}
                </select>

                <label className="mt-2 flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newStaffIsFloating}
                    onChange={(e) => setNewStaffIsFloating(e.target.checked)}
                    className="w-3.5 h-3.5 accent-teal-700 cursor-pointer"
                  />
                  <span>נייד/ת בין קבוצות</span>
                </label>

                {newStaffIsFloating && (
                  <select
                    value={newStaffFloatingMode}
                    onChange={(e) =>
                      setNewStaffFloatingMode(e.target.value as FloatingAssignmentMode)
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white"
                  >
                    <option value="auto">אוטומטי לפי חוסר</option>
                    {GROUP_KEYS.map((g) => (
                      <option key={g} value={g}>
                        הצבה לקבוצה: {GROUPS[g].label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium px-4 py-2 rounded-xl transition cursor-pointer"
                >
                  שמור גננת / איש צוות
                </button>
              </div>
            </form>
          )}

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-600">
              צוות רשום ({draftSchedules.length}):
            </div>
            <div className="flex flex-wrap gap-2">
              {draftSchedules.map((st) => (
                <div
                  key={st.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <span className="font-semibold text-slate-800">{st.staffName}</span>
                  <span className="text-slate-500">
                    {st.isFloating
                      ? `נייד (${
                          st.floatingAssignment === 'auto'
                            ? `אוטומטי • ב.מ: ${GROUPS[st.group].label}`
                            : `→ ${GROUPS[st.floatingAssignment].label}`
                        })`
                      : GROUPS[st.group].label}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteStaffMember(st.id)}
                    className="text-rose-700 hover:text-rose-900 p-0.5 rounded cursor-pointer"
                    title={`מחק את ${st.staffName}`}
                    aria-label={`מחק את ${st.staffName}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}