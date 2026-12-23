/** Contratos espelhados de `back-end/src/modules/{services,availability,appointments}`. */

export interface BookableService {
  id: string;
  name: string;
  durationMinutes: number;
  priceInCents: number;
  description: string | null;
  isActive: boolean;
}

export interface AvailabilitySlot {
  time: string;
  startAt: string;
  endAt: string;
}

export interface DayAvailability {
  date: string;
  serviceId: string;
  serviceDurationMinutes: number;
  isOpen: boolean;
  slots: AvailabilitySlot[];
}

export interface CreateAppointmentInput {
  serviceId: string;
  startAt: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
}

export type AppointmentStatus = 'SCHEDULED' | 'CANCELLED';

export interface Appointment {
  id: string;
  serviceId: string;
  customerId?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  createdAt: string;
  cancelledAt: string | null;
  service: {
    id: string;
    name: string;
    durationMinutes: number;
    priceInCents: number;
  };
}
