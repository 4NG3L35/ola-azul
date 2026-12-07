export type Gender = '' | 'M' | 'F';
export type Status = 'Activo' | 'Completado' | 'Congelada' | 'No volvió' | 'Vencido' | 'Sin inscripción';

export interface Student {
  id: number;
  lastNames: string;
  firstNames: string;
  ci: string;
  birthDate: string;
  gender: Gender;
  address: string;
  phone: string;
  guardianName: string;
  guardianPhone: string;
}

export interface Package {
  id: number;
  name: string;
  classes: number;
  price: number;
  daysPerWeek: number;
  defaultDays: string;
  active: number;
}

export interface Holiday {
  date: string;
  name: string;
  kind: string;
}

export interface Enrollment {
  id: number;
  studentId: number;
  packageId: number;
  packageName: string;
  classes: number;
  course: string;
  level: string;
  schedule: string;
  days: string;
  start: string;
  end: string;
  price: number;
  discount: number;
  discountReason: string;
  total: number;
  cash: number;
  qr: number;
  card: string;
}

export interface AuditEntry {
  at: string;
  action: string;
  entity: string;
  detail: string;
}

export interface Attendance {
  id: number;
  enrollmentId: number;
  date: string;
  at: string;
}

export interface Freeze {
  id: number;
  enrollmentId: number;
  start: string;
  ret: string;
  reason: string;
  note: string;
  reactivated: string;
}

export interface Reschedule {
  id: number;
  enrollmentId: number;
  missed: string;
  agreed: string;
  reason: string;
  note: string;
}
