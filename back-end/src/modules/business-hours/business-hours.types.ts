export interface BusinessHoursRecord {
  id: string;
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
  updatedAt: Date;
}

export interface BusinessHoursResponseDto {
  id: string;
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
  updatedAt: string;
}

export interface BusinessHoursDayInput {
  dayOfWeek: number;
  isOpen: boolean;
  openTime?: string;
  closeTime?: string;
  slotIntervalMinutes?: number;
}

export interface UpdateBusinessHoursInput {
  days: BusinessHoursDayInput[];
}

export interface UpsertBusinessHoursDayData {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
}

export interface BusinessHoursRepository {
  findAllOrdered(): Promise<BusinessHoursRecord[]>;
  findByDayOfWeek(dayOfWeek: number): Promise<BusinessHoursRecord | null>;
  replaceAll(days: readonly UpsertBusinessHoursDayData[]): Promise<BusinessHoursRecord[]>;
}
