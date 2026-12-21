import { supabase } from '@/lib/domain/supabaseClient';
import { UserRole } from '@/lib/domain/types';

export interface AppAccount {
  id: string;
  username: string;
  password: string;
  displayName: string;
  role: Exclude<UserRole, 'parent'>;
  staffId?: string;
}

const ACCOUNTS_TABLE = 'app_accounts';

function rowToAccount(row: Record<string, unknown>): AppAccount {
  return {
    id: String(row.id),
    username: String(row.username),
    password: String(row.password),
    displayName: String(row.display_name),
    role: row.role as Exclude<UserRole, 'parent'>,
    staffId: row.staff_id ? String(row.staff_id) : undefined,
  };
}

export async function fetchAccountsFromSupabase(): Promise<AppAccount[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from(ACCOUNTS_TABLE)
    .select('id, username, password, display_name, role, staff_id')
    .order('created_at', { ascending: true });

  if (error || !Array.isArray(data)) return null;
  return data.map(rowToAccount);
}

// A missing returned row is not a confirmed write (for example, a policy may hide the row).
export async function createAccountInSupabase(account: AppAccount): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.from(ACCOUNTS_TABLE).insert({
    id: account.id,
    username: account.username.trim().toLowerCase(),
    password: account.password,
    display_name: account.displayName.trim(),
    role: account.role,
    staff_id: account.staffId ?? null,
    updated_at: new Date().toISOString(),
  }).select('id').maybeSingle();
  return !error && data?.id === account.id;
}

async function updateAccountField(accountId: string, patch: { role?: AppAccount['role']; password?: string }): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.from(ACCOUNTS_TABLE)
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', accountId)
    .select('id')
    .maybeSingle();
  return !error && data?.id === accountId;
}

export function updateAccountRoleInSupabase(accountId: string, role: AppAccount['role']) {
  return updateAccountField(accountId, { role });
}

export function updateAccountPasswordInSupabase(accountId: string, password: string) {
  return updateAccountField(accountId, { password });
}

export async function deleteAccountFromSupabase(accountId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.from(ACCOUNTS_TABLE)
    .delete()
    .eq('id', accountId)
    .select('id')
    .maybeSingle();
  return !error && data?.id === accountId;
}
