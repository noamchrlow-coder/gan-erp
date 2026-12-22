'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import UserManagementPanel from '@/components/UserManagementPanel';
import {
  AppAccount,
  deleteAccountFromSupabase,
  fetchAccountsFromSupabase,
  createAccountInSupabase,
  updateAccountPasswordInSupabase,
  updateAccountRoleInSupabase,
} from '@/lib/domain/accountsApi';
import {
  ArrowDown,
  Calendar,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  HeartHandshake,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  ShieldCheck,
  ShoppingCart,
  UserCheck,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import StaffScheduleModule, {
  DayKey,
  INITIAL_STAFF_SCHEDULES,
  ParentShiftStandingRule,
  ParentVolunteerDuty,
  StaffMemberSchedule,
  StaffShortageReport,
  addDays,
  formatFullDateRange,
  getSundayOfWeek,
  toIsoDate,
} from '@/components/StaffScheduleModule';
import ShortageDashboard from '@/components/ShortageDashboard';
import { UserRole } from '@/lib/domain/types';
import { supabase } from '@/lib/domain/supabaseClient';
import KitchenProcurementModule, {
  InventoryStatus,
  KitchenInventoryItem,
} from '@/components/KitchenProcurementModule';
import MaintenanceIssuesModule, {
  IssueStatus,
  MaintenanceIssue,
} from '@/components/MaintenanceIssuesModule';

import { confirmDutyClaim, type DutyClaimResult } from '@/lib/domain/dutyClaim';
import { hasDatedDutyEnded } from '@/lib/domain/dutySignupWindow';
import { defaultTabForRole, type ActiveTab } from '@/lib/domain/workspaceTabs';
import { useDemoReportList } from '@/lib/domain/useDemoReportList';

interface AuthAccount {
  id: string;
  username: string;
  password: string;
  displayName: string;
  role: Exclude<UserRole, 'parent'>;
  staffId?: string;
}

const AUTH_STORAGE_KEY = 'gan_erp_fast_auth_accounts_v1';
const SESSION_STORAGE_KEY = 'gan_erp_fast_session_v1';
const PARENT_DUTIES_STORAGE_KEY = 'gan_erp_parent_volunteer_duties_v2';
const PARENT_SHIFT_RULES_STORAGE_KEY = 'gan_erp_parent_shift_standing_rules_v1';
const KITCHEN_STORAGE_KEY = 'gan_erp_kitchen_inventory_v1';
const ISSUES_STORAGE_KEY = 'gan_erp_maintenance_issues_v1';
const PARENT_DUTIES_TABLE = 'parent_duties';

const DEFAULT_ACCOUNTS: AuthAccount[] = [
  {
    id: 'acc-admin',
    username: 'admin',
    password: '123',
    displayName: 'אדמין ראשי',
    role: 'admin',
  },
  {
    id: 'acc-shifts',
    username: 'shibutz',
    password: '123',
    displayName: 'אחראי שיבוצים',
    role: 'shift_manager',
  },
  {
    id: 'acc-vol',
    username: 'mitnadvim',
    password: '123',
    displayName: 'אחראי מתנדבים',
    role: 'volunteer_coord',
  },
  {
    id: 'acc-procurement',
    username: 'reches',
    password: '123',
    displayName: 'אחראי/ת רכש ומטבח',
    role: 'procurement_lead',
  },
  {
    id: 'acc-treasurer',
    username: 'gizbar',
    password: '123',
    displayName: 'גזבר/ית',
    role: 'treasurer',
  },
  {
    id: 'acc-ayala',
    username: 'ayala',
    password: '123',
    displayName: 'איילה (צוות בוגרים)',
    role: 'staff',
    staffId: 'st-ayala',
  },
  {
    id: 'acc-batel',
    username: 'batel',
    password: '123',
    displayName: 'בת-אל (צוות פעוטות)',
    role: 'staff',
    staffId: 'st-bat-el',
  },
  {
    id: 'acc-lina',
    username: 'lina',
    password: '123',
    displayName: 'לינא (צוות תינוקות)',
    role: 'staff',
    staffId: 'st-lina',
  },
];

function buildAccountsWithStaff(
  baseAccounts: AuthAccount[],
  staffList: StaffMemberSchedule[]
): AuthAccount[] {
  const map = new Map<string, AuthAccount>();
  baseAccounts.forEach((acc) => map.set(acc.id, acc));

  staffList.forEach((member, idx) => {
    const accId = `acc-${member.id.replace(/^st-/, '')}`;
    const baseUsername =
      member.id.replace(/^st-/, '').replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() ||
      `staff${idx + 1}`;
    const existing = map.get(accId);
    const displayName = `${member.staffName} (${member.roleTitle})`;
    if (existing) {
      map.set(accId, {
        ...existing,
        displayName,
        role: 'staff',
        staffId: member.id,
      });
    } else {
      map.set(accId, {
        id: accId,
        username: baseUsername,
        password: '123',
        displayName,
        role: 'staff',
        staffId: member.id,
      });
    }
  });

  return Array.from(map.values());
}

const ROLE_LABELS: Record<UserRole, string> = {
  parent: 'הורה (אורח)',
  staff: 'גננת / צוות חינוכי',
  admin: 'אדמין',
  shift_manager: 'אחראי שיבוצים',
  volunteer_coord: 'אחראי מתנדבים',
  treasurer: 'גזבר/ית',
  procurement_lead: 'אחראי/ת רכש ומטבח',
};

const SUN_TO_THU_BY_WEEKDAY: Record<number, { key: DayKey; label: string }> = {
  0: { key: 'sun', label: 'ראשון' },
  1: { key: 'mon', label: 'שני' },
  2: { key: 'tue', label: 'שלישי' },
  3: { key: 'wed', label: 'רביעי' },
  4: { key: 'thu', label: 'חמישי' },
};

const WEEK_DAYS_META: { key: DayKey; label: string }[] = [
  { key: 'sun', label: 'ראשון' },
  { key: 'mon', label: 'שני' },
  { key: 'tue', label: 'שלישי' },
  { key: 'wed', label: 'רביעי' },
  { key: 'thu', label: 'חמישי' },
  { key: 'fri', label: 'שישי' },
];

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

const BUILD_FALLBACK_DATE = new Date(2026, 0, 1);

function formatShortDateLabel(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

function getMonthWeekSundays(year: number, monthIndex0Based: number): Date[] {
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

function ensureAutomaticKitchenDuties(
  existingDuties: ParentVolunteerDuty[],
  referenceDate: Date = BUILD_FALLBACK_DATE
): ParentVolunteerDuty[] {
  const byId = new Map<string, ParentVolunteerDuty>();
  for (const d of existingDuties) {
    if (d.kind === 'kitchen_duty' && d.startTime === '08:00') {
      byId.set(d.id, { ...d, startTime: '07:30' });
    } else {
      byId.set(d.id, d);
    }
  }

  const baseStamp = referenceDate.toISOString();
  const startRange = getSundayOfWeek(referenceDate);
  const endRange = addDays(startRange, 5 * 7);

  for (
    let cursor = new Date(startRange);
    cursor <= endRange;
    cursor = addDays(cursor, 1)
  ) {
    const dayMeta = SUN_TO_THU_BY_WEEKDAY[cursor.getDay()];
    if (!dayMeta) continue;

    const dateIso = toIsoDate(cursor);
    const weekStartIso = toIsoDate(getSundayOfWeek(cursor));
    const dutyId = `duty-kitchen-auto-${dateIso}`;

    if (!byId.has(dutyId)) {
      byId.set(dutyId, {
        id: dutyId,
        source: 'kitchen_duty',
        kind: 'kitchen_duty',
        title: `תורן מטבח (הורה) — יום ${dayMeta.label} (${formatShortDateLabel(cursor)})`,
        scheduleKind: 'dated',
        weekStartIso,
        dayKey: dayMeta.key,
        dayLabel: dayMeta.label,
        dateIso,
        startTime: '07:30',
        endTime: '16:00',
        notes: 'תורן מטבח יומי (ימים א׳–ה׳)',
        status: 'open',
        assignedParentFullName: '',
        createdAtIso: baseStamp,
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.dateIso && b.dateIso && a.dateIso !== b.dateIso) {
      return a.dateIso.localeCompare(b.dateIso);
    }
    return b.createdAtIso.localeCompare(a.createdAtIso);
  });
}

function getDutyWeekIso(
  dateIso: string | undefined,
  weekStartIso: string | undefined
): string | null {
  if (dateIso) {
    const parsed = new Date(`${dateIso}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return toIsoDate(getSundayOfWeek(parsed));
    }
  }
  if (weekStartIso) return weekStartIso;
  return null;
}

function mergeDutiesList(
  baseList: ParentVolunteerDuty[],
  incomingList: ParentVolunteerDuty[],
  referenceDate: Date
): ParentVolunteerDuty[] {
  const merged = new Map<string, ParentVolunteerDuty>();
  for (const item of baseList) {
    if (item?.id) merged.set(item.id, item);
  }
  for (const item of incomingList) {
    if (item?.id) merged.set(item.id, item);
  }
  return ensureAutomaticKitchenDuties(Array.from(merged.values()), referenceDate);
}

async function fetchDutiesFromSupabase(): Promise<ParentVolunteerDuty[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from(PARENT_DUTIES_TABLE)
    .select('id, data');

  if (error || !Array.isArray(data)) {
    return null;
  }

  const parsed: ParentVolunteerDuty[] = [];
  for (const row of data) {
    if (row && typeof row === 'object' && row.data && typeof row.data === 'object') {
      const duty = row.data as ParentVolunteerDuty;
      if (duty.id || row.id) {
        parsed.push({
          ...duty,
          id: duty.id || String(row.id),
        });
      }
    }
  }
  return parsed;
}

async function upsertDutyToSupabase(duty: ParentVolunteerDuty): Promise<void> {
  if (!supabase || !duty?.id) return;
  await supabase.from(PARENT_DUTIES_TABLE).upsert(
    {
      id: duty.id,
      data: duty,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
}

async function claimDutyInSupabase(duty: ParentVolunteerDuty): Promise<DutyClaimResult> {
  const db = supabase;
  if (!db) return 'unconfirmed';
  const row = { id: duty.id, data: duty, updated_at: new Date().toISOString() };
  return confirmDutyClaim({
    updateIfOpen: async () => {
      const { data, error } = await db.from(PARENT_DUTIES_TABLE)
        .update({ data: row.data, updated_at: row.updated_at })
        .eq('id', row.id)
        .eq('data->>status', 'open')
        .select('id')
        .maybeSingle();
      if (error) throw error;
      return data?.id === row.id;
    },
    insertIfMissing: async () => {
      const { data, error } = await db.from(PARENT_DUTIES_TABLE)
        .upsert(row, { onConflict: 'id', ignoreDuplicates: true })
        .select('id')
        .maybeSingle();
      if (error) throw error;
      return data?.id === row.id;
    },
  });
}

async function deleteDutyFromSupabase(dutyId: string): Promise<void> {
  if (!supabase || !dutyId) return;
  await supabase.from(PARENT_DUTIES_TABLE).delete().eq('id', dutyId);
}

export default function GanErpFastMvpPage() {
  const [clientNow, setClientNow] = useState<Date | null>(null);

  useEffect(() => {
    setClientNow(new Date());
  }, []);

  const todayDate = clientNow ?? BUILD_FALLBACK_DATE;
  const currentWeekSunday = useMemo(() => getSundayOfWeek(todayDate), [todayDate]);
  const currentWeekIso = useMemo(() => toIsoDate(currentWeekSunday), [currentWeekSunday]);
  const nextWeekSunday = useMemo(
    () => addDays(currentWeekSunday, 7),
    [currentWeekSunday]
  );
  const nextWeekIso = useMemo(() => toIsoDate(nextWeekSunday), [nextWeekSunday]);
  const extraDutiesSectionRef = useRef<HTMLDivElement | null>(null);
  const previousDutiesRef = useRef<ParentVolunteerDuty[]>([]);

  const [accounts, setAccounts] = useState<AppAccount[]>(DEFAULT_ACCOUNTS as AppAccount[]);
  const [isUserMgmtOpen, setIsUserMgmtOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    mode: 'guest_parent' | 'authenticated';
    role: UserRole;
    displayName: string;
    username?: string;
    staffId?: string;
  } | null>(null);

  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [passwordChangeMsg, setPasswordChangeMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const changingPassword = useRef(false);

  const inventory = useDemoReportList<KitchenInventoryItem>(KITCHEN_STORAGE_KEY);
  const maintenance = useDemoReportList<MaintenanceIssue>(ISSUES_STORAGE_KEY);
  const kitchenItems = inventory.items;
  const maintenanceIssues = maintenance.items;

  const [activeTab, setActiveTab] = useState<ActiveTab>('shifts');
  const [staffSchedules, setStaffSchedules] = useState<StaffMemberSchedule[]>(
    INITIAL_STAFF_SCHEDULES
  );

  useEffect(() => {
    setAccounts(
      (prev) => buildAccountsWithStaff(prev as AuthAccount[], staffSchedules) as AppAccount[]
    );
  }, [staffSchedules]);

  const [parentDuties, setParentDuties] = useState<ParentVolunteerDuty[]>(() =>
    ensureAutomaticKitchenDuties([], BUILD_FALLBACK_DATE)
  );
  const [parentShiftRules, setParentShiftRules] = useState<ParentShiftStandingRule[]>([]);
  const [isDutiesReady, setIsDutiesReady] = useState(false);

  const [staffShortageStats, setStaffShortageStats] = useState<StaffShortageReport>({
    currentWeekShortages: 0,
    currentWeekOpenedForParents: 0,
    nextWeekShortages: 0,
    nextWeekOpenedForParents: 0,
    upcomingWeekShortages: 0,
    upcomingWeekOpenedForParents: 0,
  });

  const [dutiesMonthCursor, setDutiesMonthCursor] = useState<Date>(
    () => new Date(BUILD_FALLBACK_DATE.getFullYear(), BUILD_FALLBACK_DATE.getMonth(), 1)
  );

  const [newDutyTitle, setNewDutyTitle] = useState('');
  const [newDutyScheduleKind, setNewDutyScheduleKind] = useState<
    'dated' | 'flexible' | 'recurring_weekly' | 'recurring_monthly'
  >('dated');
  const [newDutyDate, setNewDutyDate] = useState(() =>
    toIsoDate(addDays(BUILD_FALLBACK_DATE, 1))
  );
  const [newDutyStartTime, setNewDutyStartTime] = useState('07:30');
  const [newDutyEndTime, setNewDutyEndTime] = useState('11:30');
  const [newDutyHoursCount, setNewDutyHoursCount] = useState('3');
  const [newDutyNotes, setNewDutyNotes] = useState('');

  const [activeSignupKey, setActiveSignupKey] = useState<string | null>(null);
  const [parentFirstName, setParentFirstName] = useState('');
  const [parentLastName, setParentLastName] = useState('');
  const [dutyFeedback, setDutyFeedback] = useState<string | null>(null);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [signupPending, setSignupPending] = useState(false);
  const claimPending = useRef(false);

  const syncFromCloud = useCallback(async () => {
    const cloudDuties = await fetchDutiesFromSupabase();
    if (!cloudDuties) return;

    setParentDuties((prev) => {
      const merged = mergeDutiesList(prev, cloudDuties, todayDate);
      previousDutiesRef.current = merged;
      try {
        window.localStorage.setItem(PARENT_DUTIES_STORAGE_KEY, JSON.stringify(merged));
      } catch {}
      return merged;
    });
  }, [todayDate]);

  useEffect(() => {
    if (!clientNow) return;
    setParentDuties((prev) => ensureAutomaticKitchenDuties(prev, clientNow));
    setDutiesMonthCursor((prev) =>
      prev.getFullYear() === BUILD_FALLBACK_DATE.getFullYear() &&
      prev.getMonth() === BUILD_FALLBACK_DATE.getMonth()
        ? new Date(clientNow.getFullYear(), clientNow.getMonth(), 1)
        : prev
    );
    setNewDutyDate((prev) =>
      prev === toIsoDate(addDays(BUILD_FALLBACK_DATE, 1))
        ? toIsoDate(addDays(clientNow, 1))
        : prev
    );
  }, [clientNow]);

  useEffect(() => {
    let active = true;

    async function loadInitialState() {
      let initialDuties = ensureAutomaticKitchenDuties([], todayDate);

      try {
        const savedAccounts = window.localStorage.getItem(AUTH_STORAGE_KEY);
        if (savedAccounts) {
          const parsed = JSON.parse(savedAccounts);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setAccounts(
              buildAccountsWithStaff(parsed, INITIAL_STAFF_SCHEDULES) as AppAccount[]
            );
          }
        }

        const savedDutiesRaw = window.localStorage.getItem(PARENT_DUTIES_STORAGE_KEY);
        if (savedDutiesRaw) {
          const parsedDuties = JSON.parse(savedDutiesRaw);
          if (Array.isArray(parsedDuties)) {
            initialDuties = ensureAutomaticKitchenDuties(parsedDuties, todayDate);
          }
        }

        const savedRulesRaw = window.localStorage.getItem(PARENT_SHIFT_RULES_STORAGE_KEY);
        if (savedRulesRaw) {
          const parsedRules = JSON.parse(savedRulesRaw);
          if (Array.isArray(parsedRules)) {
            setParentShiftRules(parsedRules);
          }
        }

        const savedSession = window.localStorage.getItem(SESSION_STORAGE_KEY);
        if (savedSession) {
          const parsedSession = JSON.parse(savedSession);
          if (parsedSession && parsedSession.role) {
            setCurrentUser(parsedSession);
            setActiveTab(defaultTabForRole(parsedSession.role));
          }
        }
      } catch {}

      const cloudDuties = await fetchDutiesFromSupabase();
      if (cloudDuties && cloudDuties.length > 0) {
        initialDuties = mergeDutiesList(initialDuties, cloudDuties, todayDate);
      }
      const cloudAccounts = await fetchAccountsFromSupabase();
      if (cloudAccounts && cloudAccounts.length > 0 && active) {
        setAccounts(cloudAccounts);
      }
      if (!active) return;
      previousDutiesRef.current = initialDuties;
      setParentDuties(initialDuties);
      setIsDutiesReady(true);
    }

    loadInitialState();
    return () => {
      active = false;
    };
  }, [todayDate]);

  useEffect(() => {
    if (!isDutiesReady) return;
    const handleFocus = () => {
      void syncFromCloud();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [isDutiesReady, syncFromCloud]);

  useEffect(() => {
    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(accounts));
    } catch {}
  }, [accounts]);

  useEffect(() => {
    if (!isDutiesReady) return;
    try {
      window.localStorage.setItem(PARENT_DUTIES_STORAGE_KEY, JSON.stringify(parentDuties));
    } catch {}

    if (currentUser?.mode !== 'authenticated') {
      previousDutiesRef.current = parentDuties;
      return;
    }
    const prevMap = new Map<string, ParentVolunteerDuty>();
    for (const d of previousDutiesRef.current) {
      prevMap.set(d.id, d);
    }
    const nextMap = new Map<string, ParentVolunteerDuty>();
    for (const d of parentDuties) {
      nextMap.set(d.id, d);
      const prev = prevMap.get(d.id);
      if (!prev && d.status === 'open' && supabase) {
        void supabase.from(PARENT_DUTIES_TABLE).upsert(
          { id: d.id, data: d, updated_at: new Date().toISOString() },
          { onConflict: 'id', ignoreDuplicates: true }
        ).then(() => undefined);
      } else if (!prev || JSON.stringify(prev) !== JSON.stringify(d)) {
        void upsertDutyToSupabase(d);
      }
    }
    for (const [prevId] of prevMap) {
      if (!nextMap.has(prevId)) {
        void deleteDutyFromSupabase(prevId);
      }
    }
    previousDutiesRef.current = parentDuties;
  }, [parentDuties, isDutiesReady, currentUser?.mode]);

  useEffect(() => {
    if (!isDutiesReady) return;
    try {
      window.localStorage.setItem(
        PARENT_SHIFT_RULES_STORAGE_KEY,
        JSON.stringify(parentShiftRules)
      );
    } catch {}
  }, [parentShiftRules, isDutiesReady]);

  useEffect(() => {
    try {
      if (currentUser) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(currentUser));
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {}
  }, [currentUser]);

  const role: UserRole = currentUser?.role ?? 'parent';
  const isParentGuest = role === 'parent';
  const isStaffUser = role === 'staff';
  const isAdminManager =
    role === 'admin' || role === 'shift_manager' || role === 'volunteer_coord';

  const canManageProcurement =
    role === 'admin' || role === 'procurement_lead' || role === 'treasurer';
  const canManageMaintenance = isAdminManager || isStaffUser;
  const reporterName = currentUser?.displayName ?? 'הורה אורח';

  const kitchenQueue = useMemo(() => {
    let out = 0;
    let low = 0;
    let ordered = 0;
    for (const item of kitchenItems) {
      if (item.status === 'out') out += 1;
      else if (item.status === 'low') low += 1;
      else if (item.status === 'ordered') ordered += 1;
    }
    return { out, low, ordered };
  }, [kitchenItems]);

  const maintenanceSummary = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let resolved = 0;
    for (const issue of maintenanceIssues) {
      if (issue.status === 'open') open += 1;
      else if (issue.status === 'in_progress') inProgress += 1;
      else if (issue.status === 'resolved') resolved += 1;
    }
    return { open, inProgress, resolved };
  }, [maintenanceIssues]);

  const openDutiesAll = useMemo(() => {
    const seenKeys = new Set<string>();
    return parentDuties.filter((d) => {
      if (d.assignedParentFullName?.trim() || d.status === 'rejected') return false;
      const dedupeKey =
        d.kind === 'group_shift' && d.weekStartIso && d.dayKey && d.group
          ? `group:${d.weekStartIso}:${d.dayKey}:${d.group}`
          : d.kind === 'kitchen_duty' && d.dateIso
          ? `kitchen:${d.dateIso}`
          : `id:${d.id}`;
      if (seenKeys.has(dedupeKey)) return false;
      seenKeys.add(dedupeKey);
      return true;
    });
  }, [parentDuties]);

  const openDutiesSplit = useMemo(() => {
    let currentWeek = 0;
    let nextWeek = 0;
    for (const d of openDutiesAll) {
      const wIso = getDutyWeekIso(d.dateIso, d.weekStartIso);
      if (wIso === currentWeekIso) currentWeek += 1;
      else if (wIso === nextWeekIso) nextWeek += 1;
    }
    return { currentWeek, nextWeek };
  }, [openDutiesAll, currentWeekIso, nextWeekIso]);

  const openKitchenSplit = useMemo(() => {
    const seenOpenKitchenKeys = new Set<string>();
    let currentWeek = 0;
    let nextWeek = 0;

    for (const d of parentDuties) {
      if (d.kind !== 'kitchen_duty' || d.status === 'rejected') continue;
      if (d.assignedParentFullName?.trim()) continue;

      const uniqueKey = d.dateIso ? `date:${d.dateIso}` : `id:${d.id}`;
      if (seenOpenKitchenKeys.has(uniqueKey)) continue;
      seenOpenKitchenKeys.add(uniqueKey);

      const wIso = getDutyWeekIso(d.dateIso, d.weekStartIso);
      if (wIso === currentWeekIso) currentWeek += 1;
      else if (wIso === nextWeekIso) nextWeek += 1;
    }

    return { currentWeek, nextWeek };
  }, [parentDuties, currentWeekIso, nextWeekIso]);

  const handleShortageStatsChange = useCallback((stats: StaffShortageReport) => {
    setStaffShortageStats((prev) =>
      prev.currentWeekShortages === stats.currentWeekShortages &&
      prev.currentWeekOpenedForParents === stats.currentWeekOpenedForParents &&
      prev.nextWeekShortages === stats.nextWeekShortages &&
      prev.nextWeekOpenedForParents === stats.nextWeekOpenedForParents &&
      prev.upcomingWeekShortages === stats.upcomingWeekShortages &&
      prev.upcomingWeekOpenedForParents === stats.upcomingWeekOpenedForParents
        ? prev
        : {
            currentWeekShortages: stats.currentWeekShortages,
            currentWeekOpenedForParents: stats.currentWeekOpenedForParents,
            nextWeekShortages: stats.nextWeekShortages,
            nextWeekOpenedForParents: stats.nextWeekOpenedForParents,
            upcomingWeekShortages: stats.upcomingWeekShortages,
            upcomingWeekOpenedForParents: stats.upcomingWeekOpenedForParents,
          }
    );
  }, []);

  const standaloneDuties = useMemo(
    () => parentDuties.filter((d) => d.kind === 'general_volunteer'),
    [parentDuties]
  );

  const openStandaloneDutiesCount = useMemo(
    () =>
      standaloneDuties.filter(
        (d) => !d.assignedParentFullName?.trim() && d.status !== 'rejected'
      ).length,
    [standaloneDuties]
  );

  const unscheduledFlexibleOpenDuties = useMemo(
    () => openDutiesAll.filter((d) => !d.dateIso),
    [openDutiesAll]
  );

  const openDutiesMonthWeeks = useMemo(() => {
    const year = dutiesMonthCursor.getFullYear();
    const monthIdx = dutiesMonthCursor.getMonth();
    const sundays = getMonthWeekSundays(year, monthIdx);

    return sundays.map((sunday) => {
      const wIso = toIsoDate(sunday);
      const days = WEEK_DAYS_META.map((dayMeta, idx) => {
        const dDate = addDays(sunday, idx);
        const dIso = toIsoDate(dDate);

        const dayOpenDuties = openDutiesAll.filter((duty) => {
          if (duty.dateIso) return duty.dateIso === dIso;
          return duty.weekStartIso === wIso && duty.dayKey === dayMeta.key;
        });

        return {
          ...dayMeta,
          date: dDate,
          dateIso: dIso,
          dateFormatted: formatShortDateLabel(dDate),
          openDuties: dayOpenDuties,
        };
      });

      const weekOpenCount = days.reduce((acc, d) => acc + d.openDuties.length, 0);

      return {
        weekSunday: sunday,
        weekIso: wIso,
        rangeLabel: formatFullDateRange(sunday),
        weekOpenCount,
        days,
      };
    });
  }, [dutiesMonthCursor, openDutiesAll]);

  const monthTotalOpenDatedDutiesCount = useMemo(
    () => openDutiesMonthWeeks.reduce((acc, w) => acc + w.weekOpenCount, 0),
    [openDutiesMonthWeeks]
  );

  function persistDuties(nextDuties: ParentVolunteerDuty[]) {
    setParentDuties(nextDuties);
    try {
      window.localStorage.setItem(PARENT_DUTIES_STORAGE_KEY, JSON.stringify(nextDuties));
    } catch {}
  }

  function handleStaffOrAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    const cleanUser = loginUsername.trim().toLowerCase();
    const cleanPass = loginPassword.trim();

    const found = (accounts as AuthAccount[]).find(
      (acc) => acc.username.toLowerCase() === cleanUser && acc.password === cleanPass
    );

    if (!found) {
      setLoginError('שם משתמש או סיסמה אינם נכונים.');
      return;
    }

    setCurrentUser({
      mode: 'authenticated',
      role: found.role,
      displayName: found.displayName,
      username: found.username,
      staffId: found.staffId,
    });
    setActiveTab(defaultTabForRole(found.role));
    setLoginUsername('');
    setLoginPassword('');
    setPasswordChangeMsg(null);
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (changingPassword.current || currentUser?.mode !== 'authenticated') return;
    setPasswordChangeMsg(null);
    const target = accounts.find((account) => account.username === currentUser.username);
    const trimmed = newPasswordInput.trim();
    if (!target || trimmed.length < 3) {
      setPasswordChangeMsg({ ok: false, text: 'יש להזין סיסמה באורך שלושה תווים לפחות עבור חשבון קיים.' });
      return;
    }

    changingPassword.current = true;
    setIsChangingPassword(true);
    try {
      if (!(await updateAccountPasswordInSupabase(target.id, trimmed))) {
        setPasswordChangeMsg({ ok: false, text: 'שרת החשבונות לא אישר את שינוי הסיסמה. הסיסמה בדפדפן לא שונתה.' });
        return;
      }
      setAccounts((prev) => prev.map((account) =>
        account.id === target.id ? { ...account, password: trimmed } : account
      ));
      setNewPasswordInput('');
      setPasswordChangeMsg({ ok: true, text: 'שרת החשבונות אישר את שינוי הסיסמה.' });
    } catch {
      setPasswordChangeMsg({ ok: false, text: 'לא התקבל אישור לשינוי הסיסמה. נסו שוב לאחר בדיקת החיבור.' });
    } finally {
      changingPassword.current = false;
      setIsChangingPassword(false);
    }
  }

  function handleEnterAsGuestParent() {
    setLoginError(null);
    setCurrentUser({
      mode: 'guest_parent',
      role: 'parent',
      displayName: 'הורה אורח',
    });
    setActiveTab('shifts');
  }

  function handleLogout() {
    setCurrentUser(null);
    setActiveSignupKey(null);
    setDutyFeedback(null);
    setSignupError(null);
    setPasswordChangeMsg(null);
    setNewPasswordInput('');
    setIsUserMgmtOpen(false);
  }

  function handleCreateManualVolunteerDuty(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminManager || !newDutyTitle.trim()) return;

    const nowStamp = (clientNow ?? new Date()).toISOString();
    const hoursNum = Math.max(0.5, Number(newDutyHoursCount) || 2);
    const dateObj =
      newDutyScheduleKind === 'dated' && newDutyDate
        ? new Date(`${newDutyDate}T12:00:00`)
        : null;
    const dayMeta = dateObj ? SUN_TO_THU_BY_WEEKDAY[dateObj.getDay()] : undefined;

    const created: ParentVolunteerDuty = {
      id: `duty-manual-${Date.now()}`,
      source: 'manual',
      kind: 'general_volunteer',
      title: newDutyTitle.trim(),
      scheduleKind: newDutyScheduleKind,
      weekStartIso: dateObj ? toIsoDate(getSundayOfWeek(dateObj)) : undefined,
      dayKey: dayMeta?.key,
      dayLabel: dayMeta?.label,
      dateIso: newDutyScheduleKind === 'dated' ? newDutyDate : undefined,
      startTime: newDutyScheduleKind === 'dated' ? newDutyStartTime : undefined,
      endTime: newDutyScheduleKind === 'dated' ? newDutyEndTime : undefined,
      recurringHours:
        newDutyScheduleKind === 'recurring_weekly' ||
        newDutyScheduleKind === 'recurring_monthly'
          ? hoursNum
          : undefined,
      notes: newDutyNotes.trim(),
      status: 'open',
      assignedParentFullName: '',
      createdAtIso: nowStamp,
    };

    persistDuties([created, ...parentDuties]);
    void upsertDutyToSupabase(created);
    setNewDutyTitle('');
    setNewDutyNotes('');
    setDutyFeedback(`נוספה התנדבות כללית חדשה: "${created.title}".`);
  }

  async function handleParentSignupForSlot(params: {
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
    group?: 'infants' | 'toddlers' | 'preschool';
  }) {
    if (!isParentGuest || claimPending.current) return;
    const existingIdx = parentDuties.findIndex(
      (d) =>
        d.id === params.slotKey ||
        (params.kind === 'group_shift' &&
          d.kind === 'group_shift' &&
          d.weekStartIso === params.weekStartIso &&
          d.dayKey === params.dayKey &&
          d.group === params.group &&
          d.status !== 'rejected') ||
        (params.kind === 'kitchen_duty' &&
          d.kind === 'kitchen_duty' &&
          d.dateIso === params.dateIso &&
          d.status !== 'rejected')
    );

    const existingDuty = parentDuties[existingIdx];
    if (hasDatedDutyEnded(existingDuty?.dateIso ?? params.dateIso, existingDuty?.endTime ?? params.endTime)) {
      setSignupError('המשמרת כבר הסתיימה ולא ניתן להירשם.');
      return;
    }
    if (existingDuty && (existingDuty.status !== 'open' || existingDuty.assignedParentFullName?.trim())) {
      setSignupError('המקום כבר אינו פתוח להרשמה.');
      return;
    }
    let changedDuty: ParentVolunteerDuty;

    if (existingDuty) {
      changedDuty = {
        ...existingDuty,
        assignedParentFullName: params.fullName,
        status: 'assigned',
        rejectedReason: undefined,
      };
    } else {
      const nowStamp = (clientNow ?? new Date()).toISOString();
      changedDuty = {
        id: params.slotKey,
        source: params.kind === 'kitchen_duty' ? 'kitchen_duty' : 'shift_request',
        kind: params.kind,
        title: params.title,
        scheduleKind: 'dated',
        weekStartIso: params.weekStartIso,
        dayKey: params.dayKey,
        dayLabel: params.dayLabel,
        group: params.group,
        dateIso: params.dateIso,
        startTime: params.startTime,
        endTime: params.endTime,
        status: 'assigned',
        assignedParentFullName: params.fullName,
        createdAtIso: nowStamp,
      };
    }

    if (!(await submitDutyClaim(changedDuty))) return;
    setActiveSignupKey(null);
    setParentFirstName('');
    setParentLastName('');
    setDutyFeedback(`נרשם בהצלחה (${params.fullName}) עבור ${params.title}.`);
  }

  async function submitDutyClaim(duty: ParentVolunteerDuty): Promise<boolean> {
    if (claimPending.current) return false;
    claimPending.current = true;
    setSignupPending(true);
    setSignupError(null);
    setDutyFeedback(null);
    try {
      const result = await claimDutyInSupabase(duty);
      if (result === 'unavailable') {
        setSignupError('המקום אינו פנוי להרשמה.');
        return false;
      }
      if (result !== 'claimed') {
        setSignupError('לא התקבל אישור שמירה מהשרת. ההרשמה לא אושרה.');
        return false;
      }
      function withClaim(duties: ParentVolunteerDuty[]) {
        return duties.some((item) => item.id === duty.id)
          ? duties.map((item) => item.id === duty.id ? duty : item)
          : [duty, ...duties];
      }
      previousDutiesRef.current = withClaim(previousDutiesRef.current);
      setParentDuties(withClaim);
      return true;
    } finally {
      claimPending.current = false;
      setSignupPending(false);
    }
  }

  async function handleConfirmStandaloneSignup(e: React.FormEvent, dutyId: string) {
    e.preventDefault();
    if (claimPending.current) return;
    const first = parentFirstName.trim();
    const last = parentLastName.trim();
    if (!first || !last) return;
    const target = parentDuties.find((d) => d.id === dutyId);
    if (!target || target.status !== 'open' || target.assignedParentFullName?.trim()) {
      setSignupError('המקום כבר אינו פתוח להרשמה.');
      return;
    }
    if (isParentGuest && target.scheduleKind === 'dated' &&
        hasDatedDutyEnded(target.dateIso ?? '', target.endTime ?? '')) {
      setSignupError('המשמרת כבר הסתיימה ולא ניתן להירשם.');
      return;
    }
    const fullName = `${first} ${last}`;
    if (!(await submitDutyClaim({ ...target, assignedParentFullName: fullName, status: 'assigned', rejectedReason: undefined }))) return;
    setParentFirstName('');
    setParentLastName('');
    setActiveSignupKey(null);
    setDutyFeedback(`נרשם ${fullName} עבור "${target.title}".`);
  }

  function handleRejectDutyAssignment(dutyId: string) {
    if (!isAdminManager) return;
    let updatedDuty: ParentVolunteerDuty | null = null;

    const nextDuties = parentDuties.map((d) => {
      if (d.id !== dutyId) return d;
      updatedDuty = {
        ...d,
        assignedParentFullName: '',
        status: 'open',
        rejectedReason: 'נדחה ע"י אדמין — פתוח שוב להרשמה',
      };
      return updatedDuty;
    });

    persistDuties(nextDuties);
    if (updatedDuty) void upsertDutyToSupabase(updatedDuty);
    setDutyFeedback('שיבוץ ההורה בוטל והמשבצת נפתחה מחדש להרשמה.');
  }

  function handleDeleteDuty(dutyId: string) {
    if (!isAdminManager) return;
    persistDuties(parentDuties.filter((d) => d.id !== dutyId));
    void deleteDutyFromSupabase(dutyId);
  }

  function scrollToExtraDuties() {
    extraDutiesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const hasSharedWorkspace=Boolean(process.env.NEXT_PUBLIC_GAN_STAGING_SUPABASE_URL);
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-4">
        <div className="max-w-3xl w-full grid grid-cols-1 md:grid-cols-2 gap-5">
          {hasSharedWorkspace && <section dir="rtl" className="rounded-2xl bg-teal-50 border border-teal-200 p-5 space-y-3 md:col-span-2">
            <h2 className="text-lg font-bold text-teal-950">סביבת העבודה המשותפת של הגן</h2>
            <p className="text-sm text-slate-700">שיבוץ צוות, תורנויות הורים ודיווחים שמתעדכנים בין מכשירים. הורים יכולים להיכנס ללא חשבון.</p>
            <Link href="/shared" prefetch={false} className="inline-block rounded-xl bg-teal-700 px-4 py-2.5 font-semibold text-white hover:bg-teal-800">כניסה לסביבת העבודה המשותפת</Link>
          </section>}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between space-y-5 shadow-xs">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full">
                <HeartHandshake className="w-3.5 h-3.5" />
                <span>כניסת הורים מהירה (ללא חשבון)</span>
              </div>
              <h1 className="text-xl font-bold text-slate-900">לוח שיבוצים והתנדבויות הורים</h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                הורים נכנסים כאורחים ללא שם משתמש וסיסמה: רואים את לוח השיבוצים (השבוע
                הנוכחי + 4 שבועות קדימה) ונרשמים ישירות לתורן מטבח או למשמרת שפתוחה להורה.
              </p>
            </div>

            <button
              type="button"
              onClick={handleEnterAsGuestParent}
              className="w-full bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm py-3 px-4 rounded-xl transition cursor-pointer"
            >
              כניסה להורים כאורחים
            </button>
          </div>

          <form
            onSubmit={handleStaffOrAdminLogin}
            className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
                <Lock className="w-3.5 h-3.5 text-teal-700" />
                <span>כניסת צוות, אחראי שיבוצים ואדמינים</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 pt-1">
                התחברות עם שם משתמש וסיסמה
              </h2>
            </div>

            {loginError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800">
                {loginError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  שם משתמש
                </label>
                <input
                  type="text"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="שם משתמש"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  סיסמה
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="סיסמה"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm py-2.5 px-4 rounded-xl transition cursor-pointer"
            >
              התחבר למערכת
            </button>
          </form>
        </div>
      </div>
    );
  }

  const showExtraDutiesSection =
  activeTab === 'parent_duties' || (isParentGuest && activeTab === 'shifts');

  function renderAdminAssignForm(dutyId: string, compact: boolean = false) {
    return (
      <form
        onSubmit={(e) => handleConfirmStandaloneSignup(e, dutyId)}
        className={
          compact
            ? 'pt-1.5 border-t border-rose-200 space-y-1.5'
            : 'space-y-2 pt-2 border-t border-rose-200'
        }
      >
        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            required
            placeholder="שם פרטי"
            value={parentFirstName}
            onChange={(e) => setParentFirstName(e.target.value)}
            className={`rounded-lg border border-slate-300 bg-white ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
            }`}
          />
          <input
            type="text"
            required
            placeholder="שם משפחה"
            value={parentLastName}
            onChange={(e) => setParentLastName(e.target.value)}
            className={`rounded-lg border border-slate-300 bg-white ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
            }`}
          />
        </div>
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSignupKey(null)}
            className={`text-slate-600 hover:underline px-2 py-0.5 cursor-pointer ${
              compact ? 'text-[11px]' : 'text-xs'
            }`}
          >
            ביטול
          </button>
          <button
            type="submit"
            disabled={signupPending}
            className={`bg-rose-700 hover:bg-rose-800 text-white font-semibold rounded-lg cursor-pointer ${
              compact ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'
            }`}
          >
            שמור רישום הורה
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-20 md:pb-6">
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-teal-700 text-white flex items-center justify-center font-bold text-base">
              גן
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold leading-tight">
                מערכת ניהול גן — לוח שיבוצים והתנדבויות
              </h1>
              <p className="text-xs text-slate-500">
                השבוע הנוכחי: {formatFullDateRange(currentWeekSunday)} • א&apos;–ה&apos; 07:30–16:00 | ו&apos; 07:30–12:30
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasSharedWorkspace && <Link href="/shared" prefetch={false} className="rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800">סביבת העבודה המשותפת</Link>}
            {showExtraDutiesSection && openStandaloneDutiesCount > 0 && (
              <button
                type="button"
                onClick={scrollToExtraDuties}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 hover:bg-rose-200/80 border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-950 transition cursor-pointer"
              >
                <HeartHandshake className="w-3.5 h-3.5 text-rose-800" />
                <span>{openStandaloneDutiesCount} התנדבויות נוספות פתוחות</span>
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            )}

            {role === 'admin' && (
              <button
                type="button"
                onClick={() => setIsUserMgmtOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-teal-700" />
                <span>{isUserMgmtOpen ? 'סגור ניהול משתמשים' : 'ניהול משתמשים'}</span>
              </button>
            )}

            <div className="inline-flex items-center gap-1.5 bg-slate-100 rounded-xl px-3 py-1.5 border border-slate-200 text-xs font-semibold text-slate-800">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                {currentUser.displayName} ({ROLE_LABELS[role]})
              </span>
            </div>

            {currentUser.mode === 'authenticated' && (
              <form onSubmit={handleChangePassword} className="flex items-center gap-1.5">
                <input
                  type="password"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="סיסמה חדשה"
                  autoComplete="new-password"
                  disabled={isChangingPassword}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs w-28"
                />
                <button
                  type="submit"
                  disabled={isChangingPassword}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{isChangingPassword ? 'שומר…' : 'שנה סיסמה'}</span>
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>יציאה / החלפת משתמש</span>
            </button>
          </div>
        </div>
        {passwordChangeMsg && (
          <div role={passwordChangeMsg.ok ? 'status' : 'alert'} className={`max-w-6xl mx-auto mt-2 text-xs font-semibold ${passwordChangeMsg.ok ? 'text-emerald-800' : 'text-rose-800'}`}>
            {passwordChangeMsg.text}
          </div>
        )}
      </header>

      <div className="max-w-6xl w-full mx-auto flex-1 flex flex-col md:flex-row gap-6 px-4 pt-5">
        {!isParentGuest && (
          <aside className="hidden md:flex flex-col w-56 shrink-0 gap-1.5">
            {isAdminManager && (
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-right transition cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span>סטטוס חוסרים</span>
              </button>
            )}

            {(isAdminManager || isStaffUser) && (
              <button
                type="button"
                onClick={() => setActiveTab('shifts')}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-right transition cursor-pointer ${
                  activeTab === 'shifts'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <CalendarCheck2 className="w-4 h-4 shrink-0" />
                <span>לוח שיבוצים</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('kitchen')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-right transition cursor-pointer ${
                activeTab === 'kitchen'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              <span>מלאי והזמנות</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('maintenance')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-right transition cursor-pointer ${
                activeTab === 'maintenance'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Wrench className="w-4 h-4 shrink-0" />
              <span>תקלות בינוי</span>
            </button>

            {isAdminManager && (
              <button
                type="button"
                onClick={() => setActiveTab('parent_duties')}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-right transition cursor-pointer ${
                  activeTab === 'parent_duties'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <HeartHandshake className="w-4 h-4 shrink-0" />
                <span>התנדבויות</span>
              </button>
            )}
          </aside>
        )}

        <main className="flex-1 min-w-0 space-y-6">
          {isParentGuest && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('shifts')}
                className={`px-3 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${
                  activeTab === 'shifts'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-800 border-slate-200'
                }`}
              >
                לוח שיבוצים
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('kitchen')}
                className={`px-3 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${
                  activeTab === 'kitchen'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-800 border-slate-200'
                }`}
              >
                מלאי והזמנות
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('maintenance')}
                className={`px-3 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${
                  activeTab === 'maintenance'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-800 border-slate-200'
                }`}
              >
                תקלות בינוי
              </button>
            </div>
          )}
{role === 'admin' && (
  <UserManagementPanel
    isOpen={isUserMgmtOpen}
    onClose={() => setIsUserMgmtOpen(false)}
    accounts={accounts}
    currentUsername={currentUser?.username}
    onCreateAccount={async (newAccount: AppAccount) => {
      try {
        if (!(await createAccountInSupabase(newAccount))) return false;
        setAccounts((prev) => {
          const exists = prev.some((p) => p.id === newAccount.id);
          return exists
            ? prev.map((p) => (p.id === newAccount.id ? newAccount : p))
            : [newAccount, ...prev];
        });
        return true;
      } catch {
        return false;
      }
    }}
    onUpdateRole={async (accountId: string, nextRole: Exclude<UserRole, 'parent'>) => {
      try {
        const current = accounts.find((p) => p.id === accountId);
        if (!current) return false;
        if (!(await updateAccountRoleInSupabase(accountId, nextRole))) return false;
        setAccounts((prev) => prev.map((p) => (p.id === accountId ? { ...p, role: nextRole } : p)));
        return true;
      } catch {
        return false;
      }
    }}
    onResetPassword={async (accountId: string, newPassword: string) => {
      try {
        const current = accounts.find((p) => p.id === accountId);
        if (!current) return false;
        if (!(await updateAccountPasswordInSupabase(accountId, newPassword))) return false;
        setAccounts((prev) => prev.map((p) => (p.id === accountId ? { ...p, password: newPassword } : p)));
        return true;
      } catch {
        return false;
      }
    }}
    onDeleteAccount={async (accountId: string) => {
      try {
        if (!(await deleteAccountFromSupabase(accountId))) return false;
        setAccounts((prev) => prev.filter((p) => p.id !== accountId));
        return true;
      } catch {
        return false;
      }
    }}
  />
)}
          {signupError && (
            <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-900">{signupError}</p>
          )}
          {dutyFeedback && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
              <span>{dutyFeedback}</span>
              <button
                type="button"
                onClick={() => setDutyFeedback(null)}
                className="text-emerald-800 hover:underline cursor-pointer"
              >
                סגור
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && isAdminManager && (
            <ShortageDashboard
              staffShortages={{
                currentWeek: staffShortageStats.currentWeekShortages,
                nextWeek: staffShortageStats.nextWeekShortages,
                currentWeekOpenedForParents: staffShortageStats.currentWeekOpenedForParents,
                nextWeekOpenedForParents: staffShortageStats.nextWeekOpenedForParents,
              }}
              kitchenShortages={openKitchenSplit}
              kitchenQueue={kitchenQueue}
              maintenanceSummary={maintenanceSummary}
              openDutiesSplit={openDutiesSplit}
              onNavigateToShifts={() => setActiveTab('shifts')}
              onNavigateToParentDuties={() => setActiveTab('parent_duties')}
              onNavigateToKitchen={() => setActiveTab('kitchen')}
              onNavigateToMaintenance={() => setActiveTab('maintenance')}
            />
          )}

          {activeTab === 'kitchen' && (
            <KitchenProcurementModule
              items={kitchenItems}
              storageReady={inventory.ready}
              storageError={inventory.error}
              canManageProcurement={canManageProcurement}
              reporterName={reporterName}
              reporterRole={role}
              onReportShortage={(payload) => {
                const nextItem: KitchenInventoryItem = {
                  id: `kit-${crypto.randomUUID()}`,
                  ...payload,
                  updatedAtIso: new Date().toISOString(),
                };
                return inventory.save((prev) => [nextItem, ...prev]);
              }}
              onUpdateStatus={(id, status: InventoryStatus) => {
                inventory.save((prev) =>
                  prev.map((item) =>
                    item.id === id
                      ? { ...item, status, updatedAtIso: new Date().toISOString() }
                      : item
                  )
                );
              }}
              onDeleteItem={(id) => {
                inventory.save((prev) => prev.filter((item) => item.id !== id));
              }}
            />
          )}

          {activeTab === 'maintenance' && (
            <MaintenanceIssuesModule
              issues={maintenanceIssues}
              storageReady={maintenance.ready}
              storageError={maintenance.error}
              canManage={canManageMaintenance}
              reporterName={reporterName}
              reporterRole={role}
              onAddIssue={(payload) => {
                const nextIssue: MaintenanceIssue = {
                  id: `iss-${crypto.randomUUID()}`,
                  ...payload,
                  status: 'open',
                  createdAtIso: new Date().toISOString(),
                };
                return maintenance.save((prev) => [nextIssue, ...prev]);
              }}
              onUpdateStatus={(id, status: IssueStatus) => {
                maintenance.save((prev) =>
                  prev.map((issue) => (issue.id === id ? { ...issue, status } : issue))
                );
              }}
              onDeleteIssue={(id) => {
                maintenance.save((prev) => prev.filter((issue) => issue.id !== id));
              }}
            />
          )}

          {activeTab === 'shifts' && (isParentGuest || isAdminManager || isStaffUser) && (
            <StaffScheduleModule
              role={role}
              roleLabel={ROLE_LABELS[role]}
              loggedInStaffId={currentUser.staffId}
              staffSchedules={staffSchedules}
              setStaffSchedules={setStaffSchedules}
              parentDuties={parentDuties}
              setParentDuties={setParentDuties}
              parentShiftRules={parentShiftRules}
              setParentShiftRules={setParentShiftRules}
              onShortageStatsChange={handleShortageStatsChange}
              signupPending={signupPending}
              activeSignupKey={activeSignupKey}
              setActiveSignupKey={setActiveSignupKey}
              parentFirstName={parentFirstName}
              setParentFirstName={setParentFirstName}
              parentLastName={parentLastName}
              setParentLastName={setParentLastName}
              onParentSignupForSlot={handleParentSignupForSlot}
              onRejectDutyAssignment={handleRejectDutyAssignment}
            />
          )}

          {isAdminManager && activeTab === 'parent_duties' && (
            <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-teal-700 shrink-0" />
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      התנדבויות פתוחות (שאינן מאוישות) לפי שבועות וימים
                    </h2>
                    <p className="text-xs text-slate-500">
                      מציג משימות שטרם אוישו בלבד — {HEBREW_MONTHS[dutiesMonthCursor.getMonth()]}{' '}
                      {dutiesMonthCursor.getFullYear()} ({monthTotalOpenDatedDutiesCount} משימות
                      מתוארכות בחודש)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDutiesMonthCursor(
                        (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>חודש קודם</span>
                  </button>
                  <span className="text-xs font-bold text-slate-900 px-1">
                    {HEBREW_MONTHS[dutiesMonthCursor.getMonth()]} {dutiesMonthCursor.getFullYear()}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDutiesMonthCursor(
                        (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    <span>חודש הבא</span>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {openDutiesMonthWeeks.map((mw) => (
                  <div
                    key={mw.weekIso}
                    className="rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3 bg-slate-50/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-sm text-slate-900">
                        השבוע שמתאריך {mw.rangeLabel}
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-900 border border-rose-300">
                        {mw.weekOpenCount} התנדבויות פתוחות
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {mw.days.map((day) => (
                        <div
                          key={day.dateIso}
                          className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-slate-800 pb-1 border-b border-slate-100">
                            <span>
                              יום {day.label} ({day.dateFormatted})
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {day.openDuties.length} פתוחות
                            </span>
                          </div>

                          {day.openDuties.length === 0 ? (
                            <div className="text-[11px] text-emerald-700 font-medium">
                              אין התנדבויות פתוחות ביום זה
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              {day.openDuties.map((duty) => {
                                const assignKey = `admin-cal-${day.dateIso}-${duty.id}`;
                                const isFormOpen = activeSignupKey === assignKey;

                                return (
                                  <div
                                    key={`${day.dateIso}-${duty.id}`}
                                    className="rounded-lg border border-rose-300 bg-rose-50/60 p-2 text-xs space-y-1.5"
                                  >
                                    <div className="flex items-start justify-between gap-1.5">
                                      <span className="font-semibold text-rose-950 leading-snug">
                                        {duty.title}
                                      </span>
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 shrink-0">
                                        פתוח
                                      </span>
                                    </div>
                                    {duty.startTime && duty.endTime && (
                                      <div className="text-[11px] text-slate-600">
                                        שעות: {duty.startTime}–{duty.endTime}
                                      </div>
                                    )}

                                    {isFormOpen ? (
                                      renderAdminAssignForm(duty.id, true)
                                    ) : (
                                      <div className="flex items-center justify-between gap-2 pt-0.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveSignupKey(assignKey);
                                            setParentFirstName('');
                                            setParentLastName('');
                                          }}
                                          className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-900 hover:underline cursor-pointer"
                                        >
                                          <UserPlus className="w-3 h-3" />
                                          <span>רשום הורה</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => handleDeleteDuty(duty.id)}
                                          className="text-[11px] text-slate-600 hover:text-rose-800 hover:underline cursor-pointer"
                                        >
                                          הסר
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {unscheduledFlexibleOpenDuties.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50/50 p-3.5 space-y-2">
                  <div className="text-xs font-bold text-rose-950">
                    התנדבויות פתוחות ללא תאריך ספציפי ({unscheduledFlexibleOpenDuties.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {unscheduledFlexibleOpenDuties.map((duty) => {
                      const assignKey = `admin-flex-${duty.id}`;
                      const isFormOpen = activeSignupKey === assignKey;

                      return (
                        <div
                          key={duty.id}
                          className="rounded-lg bg-white border border-rose-200 p-2.5 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-900">{duty.title}</div>
                              <div className="text-[11px] text-slate-500">
                                {duty.scheduleKind === 'recurring_weekly'
                                  ? `שבועי קבוע • ${duty.recurringHours ?? 0} שעות בשבוע`
                                  : duty.scheduleKind === 'recurring_monthly'
                                  ? `חודשי קבוע • ${duty.recurringHours ?? 0} שעות בחודש`
                                  : 'גמיש (ללא תאריך ושעות)'}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveSignupKey(isFormOpen ? null : assignKey);
                                  setParentFirstName('');
                                  setParentLastName('');
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-900 hover:underline cursor-pointer"
                              >
                                <UserPlus className="w-3 h-3" />
                                <span>רשום הורה</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDuty(duty.id)}
                                className="text-[11px] text-slate-600 hover:text-rose-800 hover:underline cursor-pointer"
                              >
                                הסר
                              </button>
                            </div>
                          </div>
                          {isFormOpen && renderAdminAssignForm(duty.id, true)}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {isAdminManager && activeTab === 'parent_duties' && (
            <form
              onSubmit={handleCreateManualVolunteerDuty}
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4"
            >
              <div>
                <h2 className="text-base sm:text-lg font-bold">
                  הוספת התנדבות כללית חדשה (מחוץ ללוח המשמרות)
                </h2>
                <p className="text-xs text-slate-500">
                  תאריך ושעות ספציפיים, התנדבות גמישה ללא תאריך/שעות, או התנדבות שבועית/חודשית קבועה של X שעות.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    שם התנדבות *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="למשל: סידור חצר / תיקון מדפים / ליווי טיול"
                    value={newDutyTitle}
                    onChange={(e) => setNewDutyTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    סוג תזמון
                  </label>
                  <select
                    value={newDutyScheduleKind}
                    onChange={(e) =>
                      setNewDutyScheduleKind(
                        e.target.value as
                          | 'dated'
                          | 'flexible'
                          | 'recurring_weekly'
                          | 'recurring_monthly'
                      )
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="dated">תאריך ושעות ספציפיים</option>
                    <option value="flexible">גמיש (ללא תאריך ושעות)</option>
                    <option value="recurring_weekly">שבועי קבוע (X שעות בשבוע)</option>
                    <option value="recurring_monthly">חודשי קבוע (X שעות בחודש)</option>
                  </select>
                </div>

                {newDutyScheduleKind === 'dated' && (
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">תאריך</label>
                      <input
                        type="date"
                        value={newDutyDate}
                        onChange={(e) => setNewDutyDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">התחלה</label>
                      <input
                        type="time"
                        value={newDutyStartTime}
                        onChange={(e) => setNewDutyStartTime(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">סיום</label>
                      <input
                        type="time"
                        value={newDutyEndTime}
                        onChange={(e) => setNewDutyEndTime(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                      />
                    </div>
                  </div>
                )}

                {(newDutyScheduleKind === 'recurring_weekly' ||
                  newDutyScheduleKind === 'recurring_monthly') && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      מספר שעות ({newDutyScheduleKind === 'recurring_weekly' ? 'בשבוע' : 'בחודש'})
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={newDutyHoursCount}
                      onChange={(e) => setNewDutyHoursCount(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <input
                  type="text"
                  placeholder="הערות להורים (אופציונלי)"
                  value={newDutyNotes}
                  onChange={(e) => setNewDutyNotes(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold px-4 py-2 rounded-xl transition cursor-pointer shrink-0"
                >
                  הוסף התנדבות כללית
                </button>
              </div>
            </form>
          )}

          {showExtraDutiesSection && (
            <section
              ref={extraDutiesSectionRef}
              className="bg-rose-50/50 rounded-2xl border-2 border-rose-300 p-4 sm:p-5 space-y-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HeartHandshake className="w-5 h-5 text-rose-800 shrink-0" />
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      התנדבויות נוספות (מחוץ ללוח המשמרות)
                    </h2>
                    <p className="text-xs text-slate-600">
                      משימות כלליות, התנדבויות גמישות או קבועות — לחץ על התנדבות להרשמה מהירה.
                    </p>
                  </div>
                </div>

                <span className="text-xs font-bold px-3 py-1 rounded-full bg-rose-100 text-rose-900 border border-rose-300">
                  {openStandaloneDutiesCount} פתוחות להרשמה
                </span>
              </div>

              {standaloneDuties.length === 0 ? (
                <div className="rounded-xl border border-dashed border-rose-300 bg-white/70 p-4 text-xs text-slate-600">
                  אין כרגע התנדבויות כלליות.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {standaloneDuties.map((duty) => {
                    const signupKey = `standalone-${duty.id}`;
                    const isExpanded = activeSignupKey === signupKey;
                    const isAssigned = Boolean(duty.assignedParentFullName?.trim());
                    const isPastGuestDuty = isParentGuest && duty.scheduleKind === 'dated' &&
                      hasDatedDutyEnded(duty.dateIso ?? '', duty.endTime ?? '');
                    const scheduleSummary =
                      duty.scheduleKind === 'flexible'
                        ? 'גמיש (ללא תאריך ושעות קבועים)'
                        : duty.scheduleKind === 'recurring_weekly'
                        ? `התנדבות שבועית קבועה • ${duty.recurringHours ?? 0} שעות בשבוע`
                        : duty.scheduleKind === 'recurring_monthly'
                        ? `התנדבות חודשית קבועה • ${duty.recurringHours ?? 0} שעות בחודש`
                        : `${duty.dateIso ?? ''} ${
                            duty.startTime && duty.endTime
                              ? `(${duty.startTime}–${duty.endTime})`
                              : ''
                          }`;

                    return (
                      <div
                        key={duty.id}
                        className={`rounded-xl border p-4 space-y-3 bg-white ${
                          isAssigned ? 'border-emerald-300' : 'border-rose-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-slate-900">{duty.title}</div>
                            <div className="text-xs text-slate-600 mt-0.5">{scheduleSummary}</div>
                            {duty.notes && (
                              <div className="text-[11px] text-slate-500 mt-0.5">{duty.notes}</div>
                            )}
                          </div>

                          {isAssigned ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold bg-emerald-100 text-emerald-900 px-2.5 py-1 rounded-full shrink-0">
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>{duty.assignedParentFullName}</span>
                            </span>
                          ) : (
                            <span className="text-xs font-semibold bg-rose-100 text-rose-900 px-2.5 py-1 rounded-full shrink-0">
                              {isPastGuestDuty ? 'המשמרת הסתיימה' : 'פנוי להרשמה'}
                            </span>
                          )}
                        </div>

                        {!isAssigned && !isPastGuestDuty && (
                          <>
                            {!isExpanded ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveSignupKey(signupKey);
                                  setParentFirstName('');
                                  setParentLastName('');
                                }}
                                className={`w-full text-white text-xs font-semibold py-2 px-3 rounded-xl transition cursor-pointer ${
                                  isAdminManager
                                    ? 'bg-rose-700 hover:bg-rose-800'
                                    : 'bg-teal-700 hover:bg-teal-800'
                                }`}
                              >
                                {isAdminManager ? 'רשום הורה' : 'הירשם להתנדבות זו'}
                              </button>
                            ) : isAdminManager ? (
                              renderAdminAssignForm(duty.id, false)
                            ) : (
                              <form
                                onSubmit={(e) => handleConfirmStandaloneSignup(e, duty.id)}
                                className="space-y-2 pt-2 border-t border-rose-200"
                              >
                                <div className="grid grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    required
                                    placeholder="שם פרטי"
                                    value={parentFirstName}
                                    onChange={(e) => setParentFirstName(e.target.value)}
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                  />
                                  <input
                                    type="text"
                                    required
                                    placeholder="שם משפחה"
                                    value={parentLastName}
                                    onChange={(e) => setParentLastName(e.target.value)}
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setActiveSignupKey(null)}
                                    className="text-xs text-slate-600 hover:underline px-2 py-1 cursor-pointer"
                                  >
                                    ביטול
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={signupPending}
                                    className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg cursor-pointer"
                                  >
                                    אישור הרשמה
                                  </button>
                                </div>
                              </form>
                            )}
                          </>
                        )}

                        {isAdminManager && (
                          <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                            {isAssigned ? (
                              <button
                                type="button"
                                onClick={() => handleRejectDutyAssignment(duty.id)}
                                className="text-rose-700 hover:underline font-medium cursor-pointer"
                              >
                                בטל רישום הורה ופתח מחדש
                              </button>
                            ) : (
                              <span className="text-slate-400">ממתין להורה</span>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDeleteDuty(duty.id)}
                              className="text-slate-500 hover:text-rose-700 cursor-pointer"
                            >
                              הסר התנדבות
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {!isParentGuest && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex items-center justify-around overflow-x-auto z-20">
          {isAdminManager && (
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`flex flex-col items-center justify-center py-2 px-2 text-[11px] font-medium whitespace-nowrap ${
                activeTab === 'dashboard' ? 'text-teal-700 font-bold' : 'text-slate-500'
              }`}
            >
              <ClipboardList className="w-4 h-4 mb-0.5" />
              <span>סטטוס</span>
            </button>
          )}

          {(isAdminManager || isStaffUser) && (
            <button
              type="button"
              onClick={() => setActiveTab('shifts')}
              className={`flex flex-col items-center justify-center py-2 px-2 text-[11px] font-medium whitespace-nowrap ${
                activeTab === 'shifts' ? 'text-teal-700 font-bold' : 'text-slate-500'
              }`}
            >
              <CalendarCheck2 className="w-4 h-4 mb-0.5" />
              <span>שיבוצים</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('kitchen')}
            className={`flex flex-col items-center justify-center py-2 px-2 text-[11px] font-medium whitespace-nowrap ${
                activeTab === 'kitchen' ? 'text-teal-700 font-bold' : 'text-slate-500'
            }`}
          >
            <ShoppingCart className="w-4 h-4 mb-0.5" />
            <span>מלאי</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('maintenance')}
            className={`flex flex-col items-center justify-center py-2 px-2 text-[11px] font-medium whitespace-nowrap ${
                activeTab === 'maintenance' ? 'text-teal-700 font-bold' : 'text-slate-500'
            }`}
          >
            <Wrench className="w-4 h-4 mb-0.5" />
            <span>תקלות</span>
          </button>

          {isAdminManager && (
            <button
              type="button"
              onClick={() => setActiveTab('parent_duties')}
              className={`flex flex-col items-center justify-center py-2 px-2 text-[11px] font-medium whitespace-nowrap ${
                activeTab === 'parent_duties' ? 'text-teal-700 font-bold' : 'text-slate-500'
              }`}
            >
              <KeyRound className="w-4 h-4 mb-0.5" />
              <span>התנדבויות</span>
            </button>
          )}
        </nav>
      )}
    </div>
  );
}
