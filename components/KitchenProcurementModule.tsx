'use client';

import React, { useMemo, useState } from 'react';
import { PackagePlus, ShoppingCart, Check, Trash2 } from 'lucide-react';
import { UserRole } from '@/lib/domain/types';

export type InventoryStatus = 'ok' | 'low' | 'out' | 'ordered';

export interface KitchenInventoryItem {
  id: string;
  name: string;
  category: 'food' | 'cleaning' | 'disposables';
  quantityLabel: string;
  status: InventoryStatus;
  reportedBy: string;
  updatedAtIso: string;
}

interface Props {
  storageReady: boolean;
  storageError: string | null;
  items: KitchenInventoryItem[];
  onReportShortage: (payload: {
    name: string;
    category: KitchenInventoryItem['category'];
    quantityLabel: string;
    status: Extract<InventoryStatus, 'low' | 'out'>;
    reportedBy: string;
  }) => boolean;
  onUpdateStatus: (id: string, status: InventoryStatus) => void;
  onDeleteItem: (id: string) => void;
  canManageProcurement: boolean;
  reporterName: string;
  reporterRole: UserRole;
}

const STATUS_META: Record<InventoryStatus, { label: string; cls: string }> = {
  ok: { label: 'תקין במלאי', cls: 'bg-emerald-100 text-emerald-900' },
  low: { label: 'עומד להיגמר', cls: 'bg-amber-100 text-amber-900' },
  out: { label: 'חסר / נגמר', cls: 'bg-rose-100 text-rose-900' },
  ordered: { label: 'בהזמנה', cls: 'bg-sky-100 text-sky-900' },
};

const CATEGORY_LABEL: Record<KitchenInventoryItem['category'], string> = {
  food: 'מזון',
  cleaning: 'ניקיון',
  disposables: 'חד-פעמי',
};

function formatDateHe(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export default function KitchenProcurementModule({
  items,
  onReportShortage,
  storageReady,
  storageError,
  onUpdateStatus,
  onDeleteItem,
  canManageProcurement,
  reporterName,
  reporterRole,
}: Props) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<KitchenInventoryItem['category']>('food');
  const [quantityLabel, setQuantityLabel] = useState('');
  const [status, setStatus] = useState<'low' | 'out'>('out');
  const [guestName, setGuestName] = useState('');

  const isGuest = reporterRole === 'parent';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    const finalReporter = isGuest
      ? guestName.trim()
        ? `הורה: ${guestName.trim()}`
        : 'הורה אורח'
      : reporterName;

    if (!onReportShortage({
      name: name.trim(),
      category,
      quantityLabel: quantityLabel.trim() || 'לפי צורך',
      status,
      reportedBy: finalReporter,
    })) return;

    setName('');
    setQuantityLabel('');
    setStatus('out');
    setGuestName('');
  }

  const activeShortages = useMemo(
    () => items.filter((i) => i.status === 'out' || i.status === 'low'),
    [items]
  );

  const historyItems = useMemo(
    () => items.filter((i) => i.status === 'ordered' || i.status === 'ok'),
    [items]
  );

  function renderItemCard(item: KitchenInventoryItem) {
    return (
      <div
        key={item.id}
        className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-sm text-slate-900">{item.name}</span>
            <span className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
              {CATEGORY_LABEL[item.category]}
            </span>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                STATUS_META[item.status].cls
              }`}
            >
              {STATUS_META[item.status].label}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            כמות: {item.quantityLabel} • דווח ע״י: {item.reportedBy} • עודכן:{' '}
            {formatDateHe(item.updatedAtIso)}
          </div>
        </div>

        {canManageProcurement && (
          <div className="flex items-center gap-2 shrink-0">
            {item.status !== 'ordered' && (
              <button
                type="button"
                onClick={() => onUpdateStatus(item.id, 'ordered')}
                className="rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold px-2.5 py-1 cursor-pointer"
              >
                סמן בהזמנה
              </button>
            )}
            {item.status !== 'ok' && (
              <button
                type="button"
                onClick={() => onUpdateStatus(item.id, 'ok')}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-2.5 py-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                הגיע למלאי
              </button>
            )}
            <button
              type="button"
              onClick={() => onDeleteItem(item.id)}
              className="text-slate-500 hover:text-rose-700 p-1 cursor-pointer"
              title="מחק פריט"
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-teal-700" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                דיווח חוסר במטבח והזמנות
              </h2>
              <p className="text-xs text-slate-500">
                גם הורים יכולים לדווח על מוצר שנגמר או עומד להיגמר ללא התחברות.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-rose-50 text-rose-900 border border-rose-200 px-3 py-1 rounded-full">
            <ShoppingCart className="w-3.5 h-3.5" />
            {activeShortages.length} פריטים להזמנה
          </span>
        </div>

        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          דיווחי החוסרים בדמו נשמרים רק בדפדפן הזה. הם לא נשלחים לצוות ולא מופיעים במכשיר אחר.
        </p>
        {storageError && <p role="alert" className="text-xs font-semibold text-rose-800">{storageError}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">שם מוצר *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="למשל: טחינה, מגבונים, שקיות אשפה"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="inventory-category" className="block text-xs font-medium text-slate-600 mb-1">קטגוריה</label>
            <select
              id="inventory-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as KitchenInventoryItem['category'])}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="food">מזון</option>
              <option value="cleaning">ניקיון</option>
              <option value="disposables">חד-פעמי</option>
            </select>
          </div>

          <div>
            <label htmlFor="inventory-status" className="block text-xs font-medium text-slate-600 mb-1">מצב חוסר</label>
            <select
              id="inventory-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'low' | 'out')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="out">חסר / נגמר</option>
              <option value="low">עומד להיגמר</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={quantityLabel}
            onChange={(e) => setQuantityLabel(e.target.value)}
            placeholder="כמות מוערכת (למשל: 2 ארגזים)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          {isGuest && (
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="שם ההורה (אופציונלי)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          )}
          <div className={`flex justify-end ${isGuest ? '' : 'sm:col-span-2'}`}>
            <button
              type="submit"
            disabled={!storageReady}
              className="bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold px-4 py-2 rounded-xl cursor-pointer"
            >
              שלח דיווח חוסר
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          חוסרים פעילים להזמנה ({activeShortages.length})
        </h3>
        {activeShortages.length === 0 ? (
          <p className="text-xs text-slate-500">אין כרגע חוסרים פעילים.</p>
        ) : (
          <div className="space-y-2">{activeShortages.map(renderItemCard)}</div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          היסטוריית הזמנות ומלאי תקין ({historyItems.length})
        </h3>
        {historyItems.length === 0 ? (
          <p className="text-xs text-slate-500">אין פריטים בהיסטוריה.</p>
        ) : (
          <div className="space-y-2">{historyItems.map(renderItemCard)}</div>
        )}
      </div>
    </div>
  );
}