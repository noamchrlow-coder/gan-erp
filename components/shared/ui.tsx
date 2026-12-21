'use client';
import type { ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { UserRole } from '@/lib/domain/types';

export type Profile = { user_id: string; display_name: string; role: UserRole; active: boolean };
export type WorkspaceProps = { client: SupabaseClient; profile: Profile };
export const input = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm w-full';
export const button = 'rounded-lg bg-teal-700 text-white font-semibold px-3 py-2 disabled:opacity-50';
export const secondary = 'rounded-lg border border-slate-300 bg-white text-slate-800 px-3 py-2 disabled:opacity-50';
export const panel = 'rounded-2xl border border-slate-200 bg-white p-4 space-y-3';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0"><span className="block mb-1 text-xs font-bold">{label}</span>{children}</label>;
}

export function Notice({ error, message }: { error?: string; message?: string }) {
  return <>{error && <p role="alert" className="rounded bg-rose-50 p-2 text-rose-900">{error}</p>}
    {message && <p role="status" className="rounded bg-emerald-50 p-2 text-emerald-900">{message}</p>}</>;
}
export function ganDateKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Jerusalem'}).formatToParts(now);
  const value = Object.fromEntries(parts.map(part => [part.type,part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}
export function formatGanTime(date: string): string {
  return new Intl.DateTimeFormat('he-IL',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Jerusalem'}).format(new Date(date));
}
export function isRole(profile: Profile, ...roles: UserRole[]): boolean { return roles.includes(profile.role); }

export class DeniedSave extends Error {}
export function confirmData<T>(response: {data:T|null;error:unknown}): NonNullable<T> {
  if (response.error || response.data == null) throw new DeniedSave();
  return response.data as NonNullable<T>;
}
export function confirmWrite<T>(response: {data:T|null;error:unknown}): NonNullable<T> {
  const value = confirmData(response);
  if (value === false || value === '') throw new DeniedSave();
  return value;
}
