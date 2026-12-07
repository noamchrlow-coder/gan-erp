'use client';

import React from 'react';
import { ArrowUpLeft } from 'lucide-react';

export interface WeeklyShortageMetric {
  currentWeek: number;
  nextWeek: number;
  currentWeekOpenedForParents?: number;
  nextWeekOpenedForParents?: number;
}

export interface ShortageDashboardProps {
  staffShortages: WeeklyShortageMetric;
  kitchenShortages: WeeklyShortageMetric;
  openDutiesSplit: WeeklyShortageMetric;
  onNavigateToShifts: () => void;
  onNavigateToParentDuties: () => void;
}

export default function ShortageDashboard({
  staffShortages,
  kitchenShortages,
  openDutiesSplit,
  onNavigateToShifts,
  onNavigateToParentDuties,
}: ShortageDashboardProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* 1. שיבוצי גננות חסרים */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">שיבוצי גננות חסרים</h2>
            <span className="text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200 px-2.5 py-0.5 rounded-full">
              צוות חינוכי
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 space-y-1">
              <div className="text-xs text-slate-600">השבוע הנוכחי</div>
              <div className="text-2xl font-bold text-amber-950">
                {staffShortages.currentWeek}
              </div>
              {typeof staffShortages.currentWeekOpenedForParents === 'number' && (
                <div className="text-[11px] font-semibold text-teal-900 bg-teal-50/90 border border-teal-200 rounded-md px-2 py-0.5">
                  נפתחו להורים: {staffShortages.currentWeekOpenedForParents}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-3 space-y-1">
              <div className="text-xs text-slate-600">שבוע הבא</div>
              <div className="text-2xl font-bold text-rose-950">
                {staffShortages.nextWeek}
              </div>
              {typeof staffShortages.nextWeekOpenedForParents === 'number' && (
                <div className="text-[11px] font-semibold text-teal-900 bg-teal-50/90 border border-teal-200 rounded-md px-2 py-0.5">
                  נפתחו להורים: {staffShortages.nextWeekOpenedForParents}
                </div>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateToShifts}
          className="inline-flex items-center justify-between w-full rounded-xl border border-teal-300 bg-teal-50/70 hover:bg-teal-100/70 px-3.5 py-2.5 text-xs font-bold text-teal-950 transition cursor-pointer"
        >
          <span>מעבר ללוח השיבוצים</span>
          <ArrowUpLeft className="w-4 h-4" />
        </button>
      </div>

      {/* 2. שיבוצי מטבח חסרים */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">שיבוצי מטבח חסרים</h2>
            <span className="text-xs font-semibold bg-rose-50 text-rose-900 border border-rose-200 px-2.5 py-0.5 rounded-full">
              תורן מטבח
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-3">
              <div className="text-xs text-slate-600 mb-1">השבוע הנוכחי</div>
              <div className="text-2xl font-bold text-rose-950">
                {kitchenShortages.currentWeek}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-xs text-slate-600 mb-1">שבוע הבא</div>
              <div className="text-2xl font-bold text-slate-900">
                {kitchenShortages.nextWeek}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateToShifts}
          className="inline-flex items-center justify-between w-full rounded-xl border border-teal-300 bg-teal-50/70 hover:bg-teal-100/70 px-3.5 py-2.5 text-xs font-bold text-teal-950 transition cursor-pointer"
        >
          <span>מעבר ללוח השיבוצים</span>
          <ArrowUpLeft className="w-4 h-4" />
        </button>
      </div>

      {/* 3. סך הכל התנדבויות פתוחות */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              סך הכל התנדבויות פתוחות
            </h2>
            <span className="text-xs font-semibold bg-rose-50 text-rose-900 border border-rose-200 px-2.5 py-0.5 rounded-full">
              טרם אוישו
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-3">
              <div className="text-xs text-slate-600 mb-1">השבוע הנוכחי</div>
              <div className="text-2xl font-bold text-rose-950">
                {openDutiesSplit.currentWeek}
              </div>
            </div>

            <div className="rounded-xl bg-teal-50/70 border border-teal-200 p-3">
              <div className="text-xs text-slate-600 mb-1">שבוע הבא</div>
              <div className="text-2xl font-bold text-teal-950">
                {openDutiesSplit.nextWeek}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateToParentDuties}
          className="inline-flex items-center justify-between w-full rounded-xl border border-teal-300 bg-teal-50/70 hover:bg-teal-100/70 px-3.5 py-2.5 text-xs font-bold text-teal-950 transition cursor-pointer"
        >
          <span>מעבר לעמוד ההתנדבויות</span>
          <ArrowUpLeft className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
