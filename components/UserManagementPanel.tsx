'use client';

import React, { useState } from 'react';
import { KeyRound, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { AppAccount } from '@/lib/domain/accountsApi';
import { UserRole } from '@/lib/domain/types';

type ManagedRole = Exclude<UserRole, 'parent'>;

interface UserManagementPanelProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: AppAccount[];
  currentUsername?: string;
  onCreateAccount: (account: AppAccount) => Promise<boolean>;
  onUpdateRole: (accountId: string, role: ManagedRole) => Promise<boolean>;
  onResetPassword: (accountId: string, newPassword: string) => Promise<boolean>;
  onDeleteAccount: (accountId: string) => Promise<boolean>;
}

const ROLE_OPTIONS: { value: ManagedRole; label: string }[] = [
  { value: 'admin', label: 'אדמין' },
  { value: 'treasurer', label: 'גזבר/ית' },
  { value: 'procurement_lead', label: 'אחראי/ת רכש ומטבח' },
  { value: 'shift_manager', label: 'אחראי שיבוצים' },
  { value: 'volunteer_coord', label: 'אחראי מתנדבים' },
  { value: 'staff', label: 'גננת / צוות חינוכי' },
];

const DEFAULT_PASSWORD = '123';

export default function UserManagementPanel({
  isOpen,
  onClose,
  accounts,
  currentUsername,
  onCreateAccount,
  onUpdateRole,
  onResetPassword,
  onDeleteAccount,
}: UserManagementPanelProps) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<ManagedRole>('treasurer');
  const [defaultPassword, setDefaultPassword] = useState(DEFAULT_PASSWORD);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!isOpen) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, '_');
    const cleanDisplayName = displayName.trim();
    const cleanPassword = defaultPassword.trim() || DEFAULT_PASSWORD;

    if (!cleanUsername || !cleanDisplayName) {
      setFeedback({ type: 'err', text: 'יש למלא שם משתמש ושם תצוגה.' });
      return;
    }

    if (accounts.some((acc) => acc.username.toLowerCase() === cleanUsername)) {
      setFeedback({ type: 'err', text: 'שם המשתמש כבר קיים במערכת.' });
      return;
    }

    setIsCreating(true);
    const newAccount: AppAccount = {
      id: `acc-${cleanUsername}-${Date.now()}`,
      username: cleanUsername,
      displayName: cleanDisplayName,
      role,
      password: cleanPassword,
    };

    const ok = await onCreateAccount(newAccount);
    setIsCreating(false);

    if (!ok) {
      setFeedback({ type: 'err', text: 'שגיאה בשמירת המשתמש ב-Supabase.' });
      return;
    }

    setUsername('');
    setDisplayName('');
    setDefaultPassword(DEFAULT_PASSWORD);
    setFeedback({
      type: 'ok',
      text: `שרת החשבונות אישר את יצירת המשתמש ${cleanDisplayName} (${cleanUsername}).`,
    });
  }

  async function handleRoleChange(acc: AppAccount, nextRole: ManagedRole) {
    setFeedback(null);
    setBusyId(acc.id);
    const ok = await onUpdateRole(acc.id, nextRole);
    setBusyId(null);
    setFeedback(
      ok
        ? { type: 'ok', text: `ההרשאה של ${acc.displayName} עודכנה.` }
        : { type: 'err', text: 'לא ניתן לעדכן הרשאה ב-Supabase.' }
    );
  }

  async function handleReset(acc: AppAccount) {
    setFeedback(null);
    setBusyId(acc.id);
    const ok = await onResetPassword(acc.id, DEFAULT_PASSWORD);
    setBusyId(null);
    setFeedback(
      ok
        ? {
            type: 'ok',
            text: `שרת החשבונות אישר את איפוס הסיסמה של ${acc.displayName}.`,
          }
        : { type: 'err', text: 'לא ניתן לאפס סיסמה ב-Supabase.' }
    );
  }

  async function handleRemove(acc: AppAccount) {
    if (acc.username.toLowerCase() === (currentUsername ?? '').toLowerCase()) {
      setFeedback({ type: 'err', text: 'אי אפשר למחוק את המשתמש שמחובר כרגע.' });
      return;
    }
    setFeedback(null);
    setBusyId(acc.id);
    const ok = await onDeleteAccount(acc.id);
    setBusyId(null);
    setFeedback(
      ok
        ? { type: 'ok', text: `החשבון ${acc.displayName} נמחק.` }
        : { type: 'err', text: 'לא ניתן למחוק את החשבון ב-Supabase.' }
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5 shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-700" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">ניהול משתמשים והרשאות</h2>
              <p className="text-xs text-slate-500">
                חשבונות דמו בלבד. שינויים מוצגים רק אחרי אישור משרת החשבונות. אין להזין סיסמאות אמיתיות.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="סגור חלון"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'ok' ? 'status' : 'alert'}
            className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
        >
          <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <UserPlus className="w-4 h-4 text-teal-700" />
            <span>הוספת משתמש חדש</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                שם משתמש (באנגלית) *
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="למשל: dana_treasurer"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                שם תצוגה *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="למשל: דנה (גזברות)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">הרשאה</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as ManagedRole)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                סיסמת ברירת מחדל
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={defaultPassword}
                onChange={(e) => setDefaultPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isCreating}
              className="rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 cursor-pointer"
            >
              {isCreating ? 'יוצר חשבון...' : 'הוסף משתמש'}
            </button>
          </div>
        </form>

        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700">
            משתמשים קיימים ({accounts.length})
          </div>
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
            {accounts.map((acc) => {
              const isSelf =
                acc.username.toLowerCase() === (currentUsername ?? '').toLowerCase();
              const isBusy = busyId === acc.id;
              return (
                <div
                  key={acc.id}
                  className="bg-white p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {acc.displayName}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">
                        ({acc.username})
                      </span>
                      {isSelf && (
                        <span className="text-[11px] font-semibold bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded-full">
                          מחובר עכשיו
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      disabled={isBusy}
                      value={acc.role}
                      onChange={(e) =>
                        handleRoleChange(acc, e.target.value as ManagedRole)
                      }
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReset(acc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>אפס ל-123</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || isSelf}
                      onClick={() => handleRemove(acc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 px-2.5 py-1.5 text-xs font-semibold text-rose-800 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>מחק</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}