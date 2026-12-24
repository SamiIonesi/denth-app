import { Home, Settings, type LucideIcon } from 'lucide-react';
import type { Role } from '@/auth/types';

export type NavItem = { to: string; labelKey: string; icon: LucideIcon; roles?: Role[] };

/**
 * The single source of the sidebar. A module adds its entry here (with `roles` when it is not for
 * everyone) and its route in App.tsx; the shell needs no other change.
 */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'shell.nav.home', icon: Home },
  { to: '/settings', labelKey: 'shell.nav.settings', icon: Settings },
];

export function navFor(role: Role) {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
}
