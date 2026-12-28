import { BarChart3, MessageSquare, CalendarCheck, CalendarPlus, ClipboardList, FolderHeart, CalendarClock, Home, Package, Settings, ShieldCheck, Tag, Users, Wallet, type LucideIcon } from 'lucide-react';
import type { Role } from '@/auth/types';

export type NavItem = { to: string; labelKey: string; icon: LucideIcon; roles?: Role[] };

/**
 * The single source of the sidebar. A module adds its entry here (with `roles` when it is not for
 * everyone) and its route in App.tsx; the shell needs no other change.
 */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'shell.nav.home', icon: Home },
  { to: '/book', labelKey: 'shell.nav.book', icon: CalendarPlus, roles: ['PATIENT'] },
  { to: '/my/appointments', labelKey: 'shell.nav.myAppointments', icon: ClipboardList, roles: ['PATIENT'] },
  { to: '/prices', labelKey: 'shell.nav.prices', icon: Tag, roles: ['PATIENT'] },
  { to: '/my/record', labelKey: 'shell.nav.myRecord', icon: FolderHeart, roles: ['PATIENT'] },
  { to: '/appointments', labelKey: 'shell.nav.appointments', icon: CalendarCheck, roles: ['DOCTOR', 'ASSISTANT', 'ADMIN'] },
  { to: '/patients', labelKey: 'shell.nav.patients', icon: Users, roles: ['DOCTOR', 'ASSISTANT', 'ADMIN'] },
  { to: '/availability', labelKey: 'shell.nav.availability', icon: CalendarClock, roles: ['DOCTOR'] },
  { to: '/payments', labelKey: 'shell.nav.payments', icon: Wallet, roles: ['DOCTOR', 'ADMIN', 'PATIENT'] },
  { to: '/stock', labelKey: 'shell.nav.stock', icon: Package, roles: ['DOCTOR', 'ADMIN'] },
  { to: '/reports', labelKey: 'shell.nav.reports', icon: BarChart3, roles: ['DOCTOR', 'ADMIN'] },
  { to: '/chat', labelKey: 'shell.nav.chat', icon: MessageSquare, roles: ['PATIENT', 'DOCTOR', 'ASSISTANT'] },
  { to: '/admin', labelKey: 'shell.nav.admin', icon: ShieldCheck, roles: ['ADMIN'] },
  { to: '/settings', labelKey: 'shell.nav.settings', icon: Settings },
];

export function navFor(role: Role) {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
}
