export type Role = 'PATIENT' | 'DOCTOR' | 'ASSISTANT' | 'ADMIN';
export type Lang = 'ro' | 'en';

type Person = { firstName: string; lastName: string; phoneNo?: string | null };

export type CurrentUser = {
  id: number;
  email: string;
  role: Role;
  emailVerified: boolean;
  preferredLanguage: Lang;
  active: boolean;
  patient?: Person | null;
  doctor?:
    (Person & { id: number; clinicId: number; specialization?: { id: number; name: string } | null }) | null;
  assistant?: (Person & { clinicId?: number }) | null;
};

export function displayName(user: CurrentUser) {
  const p = user.patient ?? user.doctor ?? user.assistant;
  return p ? `${p.firstName} ${p.lastName}` : user.email;
}
