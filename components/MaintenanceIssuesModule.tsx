'use client';

import React, { useMemo, useState } from 'react';
import { Wrench, AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import { UserRole } from '@/lib/domain/types';

export type IssueSeverity = 'low' | 'medium' | 'high';
export type IssueStatus = 'open' | 'in_progress' | 'resolved';

export interface MaintenanceIssue {
  id: string;
  title: string;
  location: string;
  severity: IssueSeverity;
  status: IssueStatus;
  reportedBy: string;
  reporterRole: UserRole;
  notes?: string;
  createdAtIso: string;
}

interface Props {
  storageReady: boolean;
  storageError: string | null;
  issues: MaintenanceIssue[];
  onAddIssue: (issue: Omit<MaintenanceIssue, 'id' | 'createdAtIso' | 'status'>) => boolean;
  onUpdateStatus: (id: string, status: IssueStatus) => void;
  onDeleteIssue: (id: string) => void;
  canManage: boolean;
  reporterName: string;
  reporterRole: UserRole;
}

const SEVERITY_LABEL: Record<IssueSeverity, string> = {
  low: 'רגילה',
  medium: 'בינונית',
  high: 'דחופה',
};

const STATUS_LABEL: Record<IssueStatus, string> = {
  open: 'פתוח',
  in_progress: 'בטיפול',
  resolved: 'טופל',
};

function formatDateHe(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export default function MaintenanceIssuesModule({
  issues,
  onAddIssue,
  storageReady,
  storageError,
  onUpdateStatus,
  onDeleteIssue,
  canManage,
  reporterName,
  reporterRole,
}: Props) {
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [severity, setSeverity] = useState<IssueSeverity>('medium');
  const [notes, setNotes] = useState('');
  const [guestName, setGuestName] = useState('');

  const isGuest = reporterRole === 'parent';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    const finalReporter = isGuest
      ? guestName.trim()
        ? `הורה: ${guestName.trim()}`
        : 'הורה אורח'
      : reporterName;

    if (!onAddIssue({
      title: title.trim(),
      location: location.trim() || 'כללי',
      severity,
      reportedBy: finalReporter,
      reporterRole,
      notes: notes.trim() || undefined,
    })) return;

    setTitle('');
    setLocation('');
    setSeverity('medium');
    setNotes('');
    setGuestName('');
  }

  const activeIssues = useMemo(
    () => issues.filter((i) => i.status !== 'resolved'),
    [issues]
  );
  const resolvedIssues = useMemo(
    () => issues.filter((i) => i.status === 'resolved'),
    [issues]
  );

  function renderIssueCard(issue: MaintenanceIssue) {
    return (
      <div
        key={issue.id}
        className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-sm text-slate-900">{issue.title}</span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                issue.severity === 'high'
                  ? 'bg-rose-100 text-rose-900'
                  : issue.severity === 'medium'
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <AlertTriangle className="w-3 h-3" />
              {SEVERITY_LABEL[issue.severity]}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-900 border border-teal-200">
              <CheckCircle2 className="w-3 h-3" />
              {STATUS_LABEL[issue.status]}
            </span>
          </div>
          <div className="text-xs text-slate-500">
            מיקום: {issue.location} • דווח ע״י: {issue.reportedBy} • תאריך:{' '}
            {formatDateHe(issue.createdAtIso)}
            {issue.notes ? ` • ${issue.notes}` : ''}
          </div>
        </div>

        {canManage && (
          <div className="flex items-center gap-2 shrink-0">
            <select
              value={issue.status}
              onChange={(e) => onUpdateStatus(issue.id, e.target.value as IssueStatus)}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white"
            >
              <option value="open">פתוח</option>
              <option value="in_progress">בטיפול</option>
              <option value="resolved">טופל</option>
            </select>
            <button
              type="button"
              onClick={() => onDeleteIssue(issue.id)}
              className="text-slate-500 hover:text-rose-700 p-1 cursor-pointer"
              title="מחק תקלה"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-teal-700" />
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              דיווח תקלת בינוי ותחזוקה
            </h2>
            <p className="text-xs text-slate-500">פתוח לדיווח מהיר גם להורים ללא התחברות.</p>
          </div>
        </div>

        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          דיווחי התחזוקה בדמו נשמרים רק בדפדפן הזה. הם לא נשלחים לצוות ולא מופיעים במכשיר אחר.
        </p>
        {storageError && <p role="alert" className="text-xs font-semibold text-rose-800">{storageError}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">תיאור התקלה *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="למשל: ברז דולף בכיור / מזגן לא מקרר"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">מיקום בגן</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="חצר / מטבח / כיתת תינוקות"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="maintenance-severity" className="block text-xs font-medium text-slate-600 mb-1">דחיפות</label>
            <select
              id="maintenance-severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="low">רגילה</option>
              <option value="medium">בינונית</option>
              <option value="high">דחופה</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {isGuest && (
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="שם ההורה (אופציונלי)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          )}
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="הערות נוספות (אופציונלי)"
            className={`rounded-xl border border-slate-200 px-3 py-2 text-sm ${
              isGuest ? 'sm:col-span-2' : 'sm:col-span-3'
            }`}
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!storageReady}
            className="bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold px-4 py-2 rounded-xl cursor-pointer"
          >
            שלח דיווח תקלה
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          תקלות פתוחות ובטיפול ({activeIssues.length})
        </h3>
        {activeIssues.length === 0 ? (
          <p className="text-xs text-slate-500">אין כרגע תקלות פתוחות.</p>
        ) : (
          <div className="space-y-2.5">{activeIssues.map(renderIssueCard)}</div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          תקלות שטופלו ({resolvedIssues.length})
        </h3>
        {resolvedIssues.length === 0 ? (
          <p className="text-xs text-slate-500">אין תקלות שסומנו כטופלו.</p>
        ) : (
          <div className="space-y-2.5">{resolvedIssues.map(renderIssueCard)}</div>
        )}
      </div>
    </div>
  );
}