import type { UserRole } from './types';

export type ActiveTab = 'dashboard' | 'shifts' | 'parent_duties' | 'kitchen' | 'maintenance';

export function defaultTabForRole(role: UserRole): ActiveTab {
  return role === 'procurement_lead' || role === 'treasurer' ? 'kitchen' : 'shifts';
}
