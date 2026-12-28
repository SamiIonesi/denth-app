import type { Role } from '@/auth/types';
/** Shapes returned by the backend, as the screens use them (verified against the running API). */
export type PersonRef = { id: number; firstName: string; lastName: string };
export type Specialization = { id: number; name: string };

export type AppointmentStatus = 'REQUESTED' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';

export type Appointment = {
  id: number;
  patientId: number;
  doctorId: number;
  dateTime: string;
  status: AppointmentStatus;
  patient: PersonRef & { phoneNo: string };
  doctor: PersonRef & { clinicId: number; clinic: Clinic; specialization: Specialization };
  /** False for appointments of another clinic: staff can see them but not change them. */
  editable: boolean;
  clinicMedicalService: {
    id: number;
    price: string;
    medicalService: { id: number; name: string; estimatedDurationMin: number };
  };
};

export type Slots = { doctorId: number; date: string; durationMin: number; slots: { start: string; time: string }[] };

export type Doctor = PersonRef & {
  clinicId: number;
  specialization: Specialization;
  clinic: { id: number; name: string; shortName: string };
};

export type ClinicService = {
  id: number;
  price: string;
  medicalService: { id: number; name: string; estimatedDurationMin: number; specialization: Specialization | null };
};

export const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type AvailabilityPeriod = { id?: number; weekday: Weekday; startTime: string; endTime: string };
export type TimeOff = { id: number; doctorId: number; startDate: string; endDate: string; reason: string | null };

export type Patient = PersonRef & {
  phoneNo: string;
  city: { id: number; name: string } | null;
  nationalId?: string | null;
  birthDate?: string | null;
  user: { email: string; active: boolean };
  /** Only on the detail call: true when the logged-in doctor may open the medical tabs. */
  medicalAccess?: boolean;
};

export type MedicalRecord = {
  patient: PersonRef & { birthDate: string | null };
  record: { id: number; medicalHistory: string; allergies: string; updatedAt: string };
};

export const DOCUMENT_TYPES = ['X_RAY', 'PRESCRIPTION', 'CONSENT_FORM', 'LAB_RESULT', 'OTHER'] as const;
export type MedicalDocument = { id: number; treatmentId: number; type: string; filePath: string; uploadedAt: string };

export type Treatment = {
  id: number;
  patientId: number;
  appointmentId: number | null;
  description: string;
  date: string;
  doctor: PersonRef;
  items: {
    clinicMedicalServiceId: number;
    quantity: number;
    unitPrice: string;
    clinicMedicalService: { medicalService: { id: number; name: string } };
  }[];
  medicalDocuments: MedicalDocument[];
  totals: { total: string; paid: string; pending: string; balance: string };
};

export type Payment = {
  id: number;
  patientId: number;
  amount: string;
  method: 'CASH' | 'CARD' | 'ONLINE';
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';
  date: string;
  patient: PersonRef;
  allocations: { treatmentId: number; amount: string; treatment: { id: number; description: string; date: string } }[];
};

export const STOCK_CATEGORIES = ['INSTRUMENT', 'MATERIAL', 'MEDICATION', 'EQUIPMENT'] as const;
export type StockItem = {
  id: number;
  name: string;
  category: (typeof STOCK_CATEGORIES)[number];
  quantity: number;
  minimumQuantity: number;
  unit: string;
};
export type Supplier = { id: number; name: string; phoneNo: string; email: string; contactPerson: string | null };

export type OrderStatus = 'SENT' | 'CONFIRMED' | 'DELIVERED';
export type Order = {
  id: number;
  status: OrderStatus;
  date: string;
  supplier: { id: number; name: string; email: string };
  doctor: PersonRef;
  items: { id: number; quantity: number; unitPrice: string; stockItem: { id: number; name: string; unit: string } }[];
};

export type Clinic = { id: number; name: string; shortName: string };

export type AdminInvitation = { id: number; email: string; role: 'DOCTOR' | 'ASSISTANT' | 'ADMIN'; clinicId: number | null; expiresAt: string; usedAt: string | null };
export type AdminUser = { id: number; email: string; role: Role; emailVerified: boolean; active: boolean; createdAt: string };
export type City = { id: number; name: string; countyId: number };
export type ClinicFull = Clinic & { street: string; streetNo: string; postalCode: string; phoneNo: string; email: string; city: { id: number; name: string } };
export type CatalogService = { id: number; name: string; description: string; estimatedDurationMin: number; specialization: Specialization | null };

export type NotificationItem = {
  id: number;
  type: 'APPOINTMENT_REMINDER' | 'STOCK_ALERT' | 'ACCOUNT' | 'GENERAL';
  message: string;
  read: boolean;
  createdAt: string;
};

export type ChatContact = { userId: number; name: string; role: 'DOCTOR' | 'PATIENT' };
export type ChatConversation = {
  otherUserId: number;
  name: string;
  unread: number;
  lastMessage: ChatMessage;
};
export type ChatMessage = {
  id: number;
  senderId: number;
  receiverId: number;
  content: string;
  sentAt: string;
  read: boolean;
};

export type WaitingEntry = {
  id: number;
  date: string;
  notifiedAt: string | null;
  doctor: { id: number; firstName: string; lastName: string; clinic: Clinic };
  clinicMedicalService: { id: number; medicalService: { name: string } };
};

export type AuditEntry = {
  id: number;
  userId: number | null;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  affectedEntity: string;
  affectedEntityId: number;
  oldValue: unknown;
  newValue: unknown;
  timestamp: string;
};
