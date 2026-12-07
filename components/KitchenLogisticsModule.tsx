'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  Receipt,
  XCircle,
} from 'lucide-react';
import {
  MOCK_HOUSEHOLDS,
  MOCK_RECIPES,
} from '@/lib/domain/mockData';
import {
  KitchenItem,
  PettyCashReceipt,
  UserRole,
} from '@/lib/domain/types';

const KITCHEN_CATEGORY_LABELS: Record<KitchenItem['category'], string> = {
  dry: 'יבשים וקטניות',
  produce: 'ירקות ופירות',
  dairy: 'חלב וקירור',
  frozen: 'קפואים',
  cleaning: 'ניקיון והיגיינה',
};

const KITCHEN_STATUS_BADGE: Record<
  KitchenItem['status'],
  { label: string; className: string }
> = {
  in_stock: {
    label: 'במלאי תקין',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  low: {
    label: 'מלאי נמוך',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  out_of_stock: {
    label: 'חסר במלאי',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

function deriveKitchenStatus(
  quantityOnHand: number,
  minThreshold: number
): KitchenItem['status'] {
  if (quantityOnHand <= 0) return 'out_of_stock';
  if (quantityOnHand < minThreshold) return 'low';
  return 'in_stock';
}

interface KitchenLogisticsModuleProps {
  role: UserRole;
  roleLabel: string;
  kitchenItems: KitchenItem[];
  setKitchenItems: React.Dispatch<React.SetStateAction<KitchenItem[]>>;
  pettyCash: PettyCashReceipt[];
  setPettyCash: React.Dispatch<React.SetStateAction<PettyCashReceipt[]>>;
}

export default function KitchenLogisticsModule({
  roleLabel,
  kitchenItems,
  setKitchenItems,
  pettyCash,
  setPettyCash,
}: KitchenLogisticsModuleProps) {
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<KitchenItem['category']>('produce');
  const [newItemUnit, setNewItemUnit] = useState('יחידות');
  const [newItemQty, setNewItemQty] = useState(2);
  const [newItemMin, setNewItemMin] = useState(2);

  const [receiptMerchant, setReceiptMerchant] = useState('');
  const [receiptAmount, setReceiptAmount] = useState('');
  const [receiptCategory, setReceiptCategory] =
    useState<PettyCashReceipt['category']>('kitchen');
  const [receiptDesc, setReceiptDesc] = useState('');

  const lowOrOutKitchenCount = kitchenItems.filter(
    (k) => k.status === 'low' || k.status === 'out_of_stock'
  ).length;

  function handleAdjustQuantity(itemId: string, delta: number) {
    setKitchenItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const nextQty = Math.max(0, Number((item.quantityOnHand + delta).toFixed(1)));
        return {
          ...item,
          quantityOnHand: nextQty,
          status: deriveKitchenStatus(nextQty, item.minThreshold),
          lastUpdated: '2026-12-05',
        };
      })
    );
  }

  function handleAddKitchenItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newItemName.trim()) return;
    const qty = Math.max(0, Number(newItemQty) || 0);
    const min = Math.max(0, Number(newItemMin) || 0);

    const created: KitchenItem = {
      id: `kit-${Date.now()}`,
      name: newItemName.trim(),
      category: newItemCategory,
      unit: newItemUnit.trim() || 'יחידות',
      quantityOnHand: qty,
      minThreshold: min,
      status: deriveKitchenStatus(qty, min),
      lastUpdated: '2026-12-05',
    };

    setKitchenItems((prev) => [created, ...prev]);
    setNewItemName('');
    setNewItemQty(2);
  }

  function handleAddPettyCash(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(receiptAmount);
    if (!receiptMerchant.trim() || Number.isNaN(numericAmount) || numericAmount <= 0) return;

    const newReceipt: PettyCashReceipt = {
      id: `pc-${Date.now()}`,
      submittedBy: roleLabel,
      date: '2026-12-05',
      amount: numericAmount,
      merchant: receiptMerchant.trim(),
      category: receiptCategory,
      description: receiptDesc.trim() || 'רכישה שוטפת לגן',
      receiptUrlOrName: 'קבלה_חדשה.jpg',
      status: 'pending',
    };

    setPettyCash((prev) => [newReceipt, ...prev]);
    setReceiptMerchant('');
    setReceiptAmount('');
    setReceiptDesc('');
  }

  function handleUpdateReceiptStatus(
    receiptId: string,
    status: PettyCashReceipt['status']
  ) {
    setPettyCash((prev) =>
      prev.map((r): PettyCashReceipt => (r.id === receiptId ? { ...r, status } : r))
    );
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAddKitchenItem}
        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">ניהול מלאי מטבח ולוגיסטיקה</h2>
          <span className="text-xs text-slate-500">
            פריטים נמוכים/חסרים: {lowOrOutKitchenCount}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              שם פריט במלאי
            </label>
            <input
              type="text"
              required
              placeholder="למשל: טחינה גולמית / מגבונים"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              קטגוריה
            </label>
            <select
              value={newItemCategory}
              onChange={(e) =>
                setNewItemCategory(e.target.value as KitchenItem['category'])
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {(Object.keys(KITCHEN_CATEGORY_LABELS) as KitchenItem['category'][]).map(
                (cat) => (
                  <option key={cat} value={cat}>
                    {KITCHEN_CATEGORY_LABELS[cat]}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              כמות / יחידה
            </label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                step="0.5"
                value={newItemQty}
                onChange={(e) => setNewItemQty(Number(e.target.value))}
                className="w-20 rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
              />
              <input
                type="text"
                value={newItemUnit}
                onChange={(e) => setNewItemUnit(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              סף מינימום
            </label>
            <input
              type="number"
              min={0}
              step="0.5"
              value={newItemMin}
              onChange={(e) => setNewItemMin(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium px-4 py-2 rounded-xl transition cursor-pointer"
          >
            + הוסף פריט למלאי
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {kitchenItems.map((item) => {
          const badge = KITCHEN_STATUS_BADGE[item.status];
          return (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm sm:text-base">{item.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {KITCHEN_CATEGORY_LABELS[item.category]} • סף מינימום:{' '}
                    {item.minThreshold} {item.unit} • עודכן: {item.lastUpdated}
                  </div>
                </div>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full border font-medium shrink-0 ${badge.className}`}
                >
                  {badge.label}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div className="text-sm font-bold text-slate-900">
                  במלאי: {item.quantityOnHand} {item.unit}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAdjustQuantity(item.id, -1)}
                    aria-label={`הפחת כמות של ${item.name}`}
                    className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustQuantity(item.id, 1)}
                    aria-label={`הוסף כמות ל-${item.name}`}
                    className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <h3 className="text-base font-bold">
          מתכונים ותפריט יומי ({MOCK_HOUSEHOLDS.length} משפחות/ילדים)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {MOCK_RECIPES.map((recipe) => {
            const missingIngredients = recipe.ingredients.filter((ing) => {
              if (!ing.kitchenItemId) return false;
              const linked = kitchenItems.find((k) => k.id === ing.kitchenItemId);
              return !linked || linked.status === 'out_of_stock';
            });

            return (
              <div
                key={recipe.id}
                className="rounded-xl border border-slate-200 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">{recipe.title}</span>
                  <span className="text-xs text-slate-500">{recipe.servings} מנות</span>
                </div>
                <p className="text-xs text-slate-600">
                  רכיבים:{' '}
                  {recipe.ingredients.map((i) => `${i.name} (${i.quantity})`).join(', ')}
                </p>
                <p className="text-xs text-slate-500">
                  אלרגנים / התאמות: {recipe.allergens.join(', ')}
                </p>
                {missingIngredients.length > 0 ? (
                  <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1">
                    חסר במלאי עבור: {missingIngredients.map((m) => m.name).join(', ')}
                  </div>
                ) : (
                  <div className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
                    כל הרכיבים המקושרים זמינים במלאי
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Receipt className="w-4 h-4 text-teal-700" />
          <h3 className="text-base font-bold">קופה קטנה ודיווחי הוצאות שוטפות</h3>
        </div>

        <form
          onSubmit={handleAddPettyCash}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
        >
          <input
            type="text"
            required
            placeholder="שם בית עסק / ספק"
            value={receiptMerchant}
            onChange={(e) => setReceiptMerchant(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            required
            min={1}
            step="0.5"
            placeholder="סכום (₪)"
            value={receiptAmount}
            onChange={(e) => setReceiptAmount(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={receiptCategory}
            onChange={(e) =>
              setReceiptCategory(e.target.value as PettyCashReceipt['category'])
            }
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="kitchen">מטבח והזנה</option>
            <option value="supplies">ציוד ויצירה</option>
            <option value="maintenance">תחזוקה</option>
            <option value="activity">פעילות והעשרה</option>
          </select>
          <input
            type="text"
            placeholder="פירוט קצר"
            value={receiptDesc}
            onChange={(e) => setReceiptDesc(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium px-3 py-2 rounded-xl transition cursor-pointer"
          >
            + דווח קבלה
          </button>
        </form>

        <div className="divide-y divide-slate-100">
          {pettyCash.map((rec) => (
            <div
              key={rec.id}
              className="py-3 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <div className="text-sm font-semibold">
                  {rec.merchant} — {rec.amount.toLocaleString('he-IL')} ₪
                </div>
                <div className="text-xs text-slate-500">
                  {rec.description} • דווח ע&quot;י {rec.submittedBy} ({rec.date})
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                    rec.status === 'reimbursed'
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {rec.status === 'reimbursed' ? 'שולם / הוחזר' : 'ממתין להחזר'}
                </span>

                {rec.status === 'pending' ? (
                  <button
                    type="button"
                    onClick={() => handleUpdateReceiptStatus(rec.id, 'reimbursed')}
                    className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                    title="סמן כשולם / הוחזר"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleUpdateReceiptStatus(rec.id, 'pending')}
                    className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                    title="החזר לממתין"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}