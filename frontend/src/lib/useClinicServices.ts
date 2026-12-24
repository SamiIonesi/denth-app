import { useApiQuery } from './queries';
import type { ClinicService } from '@/types/domain';

/**
 * The services a doctor can perform: the clinic's price list narrowed to the doctor's specialization
 * (a service without a specialization is open to everyone). The API enforces the same rule.
 */
export function useClinicServices(clinicId?: number, specializationId?: number) {
  const query = useApiQuery<ClinicService[]>(`/clinics/${clinicId}/services`, undefined, Boolean(clinicId));
  const services = query.data?.filter(
    (s) => !s.medicalService.specialization || s.medicalService.specialization.id === specializationId,
  );
  return { ...query, services };
}
