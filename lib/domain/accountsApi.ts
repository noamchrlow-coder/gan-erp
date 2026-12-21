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

export async function upsertAccountToSupabase(account: AppAccount): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from(ACCOUNTS_TABLE).upsert(
    {
      id: account.id,
      username: account.username.trim().toLowerCase(),
      password: account.password,
      display_name: account.displayName.trim(),
      role: account.role,
      staff_id: account.staffId ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  return !error;
}

export async function deleteAccountFromSupabase(accountId: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase
    .from(ACCOUNTS_TABLE)
    .delete()
    .eq('id', accountId);
  return !error;
}