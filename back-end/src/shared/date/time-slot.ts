export const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;
const MILLISECONDS_PER_MINUTE = 60_000;

export interface CivilDateParts {
  year: number;
  month: number;
  day: number;
}

export interface ZonedDateTimeParts {
  date: string;
  time: string;
  dayOfWeek: number;
}

export interface TimeInterval {
  startAt: Date;
  endAt: Date;
}

export interface AvailabilityTimeSlot {
  time: string;
  startAt: Date;
  endAt: Date;
}

export interface GenerateCandidateTimeSlotsParams {
  date: string;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
  serviceDurationMinutes: number;
  timeZone: string;
}

export interface FilterAvailableTimeSlotsParams {
  candidates: readonly AvailabilityTimeSlot[];
  occupiedIntervals: readonly TimeInterval[];
  now: Date;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getZonedPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  formatterCache.set(timeZone, formatter);
  return formatter;
}

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

function padFourDigits(value: number): string {
  return String(value).padStart(4, '0');
}

export function parseCivilDate(date: string): CivilDateParts | null {
  if (!DATE_YYYY_MM_DD_REGEX.test(date)) {
    return null;
  }

  const [yearText, monthText, dayText] = date.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  const utcProbe = new Date(Date.UTC(year, month - 1, day));
  const isCalendarValid =
    utcProbe.getUTCFullYear() === year &&
    utcProbe.getUTCMonth() + 1 === month &&
    utcProbe.getUTCDate() === day;

  if (!isCalendarValid) {
    return null;
  }

  return { year, month, day };
}

export function isValidDateString(date: string): boolean {
  return parseCivilDate(date) !== null;
}

export function isValidTimeString(time: string): boolean {
  return TIME_HH_MM_REGEX.test(time);
}

export function parseTimeToMinutes(time: string): number {
  if (!isValidTimeString(time)) {
    throw new Error(`Horário inválido "${time}". Esperado formato HH:mm.`);
  }

  const [hoursText, minutesText] = time.split(':');
  return Number(hoursText) * MINUTES_PER_HOUR + Number(minutesText);
}

export function formatMinutesToTime(totalMinutes: number): string {
  if (
    !Number.isInteger(totalMinutes) ||
    totalMinutes < 0 ||
    totalMinutes >= MINUTES_PER_DAY
  ) {
    throw new Error(
      `Minutos fora do intervalo diário válido (0..${MINUTES_PER_DAY - 1}): ${totalMinutes}.`,
    );
  }

  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;

  return `${padTwoDigits(hours)}:${padTwoDigits(minutes)}`;
}

export function getDayOfWeekFromDate(date: string): number {
  const parts = parseCivilDate(date);
  if (!parts) {
    throw new Error(`Data inválida "${date}". Esperado formato YYYY-MM-DD real.`);
  }

  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

export function addDaysToDateString(date: string, days: number): string {
  const parts = parseCivilDate(date);
  if (!parts) {
    throw new Error(`Data inválida "${date}". Esperado formato YYYY-MM-DD real.`);
  }

  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));

  return `${padFourDigits(shifted.getUTCFullYear())}-${padTwoDigits(shifted.getUTCMonth() + 1)}-${padTwoDigits(shifted.getUTCDate())}`;
}

export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * MILLISECONDS_PER_MINUTE);
}

function extractTimeZoneCalendarValues(
  instant: Date,
  timeZone: string,
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const parts = getZonedPartsFormatter(timeZone).formatToParts(instant);
  const values: Record<string, number> = {};

  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  }

  const rawHour = values['hour'] ?? 0;

  return {
    year: values['year'] ?? 0,
    month: values['month'] ?? 1,
    day: values['day'] ?? 1,
    hour: rawHour === HOURS_PER_DAY ? 0 : rawHour,
    minute: values['minute'] ?? 0,
    second: values['second'] ?? 0,
  };
}

export function getTimeZoneOffsetMilliseconds(instant: Date, timeZone: string): number {
  const zoned = extractTimeZoneCalendarValues(instant, timeZone);
  const zonedAsUtcMs = Date.UTC(
    zoned.year,
    zoned.month - 1,
    zoned.day,
    zoned.hour,
    zoned.minute,
    zoned.second,
    instant.getUTCMilliseconds(),
  );

  return zonedAsUtcMs - instant.getTime();
}

export function formatInstantInTimeZone(
  instant: Date,
  timeZone: string,
): ZonedDateTimeParts {
  const zoned = extractTimeZoneCalendarValues(instant, timeZone);
  const date = `${padFourDigits(zoned.year)}-${padTwoDigits(zoned.month)}-${padTwoDigits(zoned.day)}`;
  const time = `${padTwoDigits(zoned.hour)}:${padTwoDigits(zoned.minute)}`;

  return {
    date,
    time,
    dayOfWeek: getDayOfWeekFromDate(date),
  };
}

export function zonedDateTimeToUtc(
  date: string,
  time: string,
  timeZone: string,
): Date {
  const dateParts = parseCivilDate(date);
  if (!dateParts) {
    throw new Error(`Data inválida "${date}". Esperado formato YYYY-MM-DD real.`);
  }

  const totalMinutes = parseTimeToMinutes(time);
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;

  const targetAsUtcMs = Date.UTC(
    dateParts.year,
    dateParts.month - 1,
    dateParts.day,
    hours,
    minutes,
    0,
    0,
  );

  const firstOffsetMs = getTimeZoneOffsetMilliseconds(
    new Date(targetAsUtcMs),
    timeZone,
  );
  const firstCandidate = new Date(targetAsUtcMs - firstOffsetMs);

  const refinedOffsetMs = getTimeZoneOffsetMilliseconds(firstCandidate, timeZone);
  return new Date(targetAsUtcMs - refinedOffsetMs);
}

export function getZonedDayBoundsUtc(date: string, timeZone: string): TimeInterval {
  const startAt = zonedDateTimeToUtc(date, '00:00', timeZone);
  const nextDate = addDaysToDateString(date, 1);
  const endAt = zonedDateTimeToUtc(nextDate, '00:00', timeZone);

  return { startAt, endAt };
}

/**
 * Valida sobreposição entre dois intervalos semiabertos [startAt, endAt).
 * Intervalos contíguos (ex.: [09:00, 09:30) e [09:30, 10:00)) NÃO conflitam.
 */
export function hasIntervalOverlap(
  candidate: TimeInterval,
  existing: TimeInterval,
): boolean {
  return (
    candidate.startAt.getTime() < existing.endAt.getTime() &&
    candidate.endAt.getTime() > existing.startAt.getTime()
  );
}

export function hasAnyIntervalOverlap(
  candidate: TimeInterval,
  existingIntervals: readonly TimeInterval[],
): boolean {
  return existingIntervals.some((existing) => hasIntervalOverlap(candidate, existing));
}

export function generateCandidateTimeSlots(
  params: GenerateCandidateTimeSlotsParams,
): AvailabilityTimeSlot[] {
  const {
    date,
    openTime,
    closeTime,
    slotIntervalMinutes,
    serviceDurationMinutes,
    timeZone,
  } = params;

  if (!Number.isInteger(slotIntervalMinutes) || slotIntervalMinutes <= 0) {
    throw new Error('slotIntervalMinutes deve ser um número inteiro positivo.');
  }

  if (!Number.isInteger(serviceDurationMinutes) || serviceDurationMinutes <= 0) {
    throw new Error('serviceDurationMinutes deve ser um número inteiro positivo.');
  }

  const openMinutes = parseTimeToMinutes(openTime);
  const closeMinutes = parseTimeToMinutes(closeTime);

  if (openMinutes >= closeMinutes) {
    return [];
  }

  const closeAt = zonedDateTimeToUtc(date, closeTime, timeZone);
  const slots: AvailabilityTimeSlot[] = [];

  for (
    let startMinutes = openMinutes;
    startMinutes + serviceDurationMinutes <= closeMinutes;
    startMinutes += slotIntervalMinutes
  ) {
    const time = formatMinutesToTime(startMinutes);
    const startAt = zonedDateTimeToUtc(date, time, timeZone);
    const endAt = addMinutes(startAt, serviceDurationMinutes);

    if (endAt.getTime() <= closeAt.getTime()) {
      slots.push({ time, startAt, endAt });
    }
  }

  return slots;
}

export function filterAvailableTimeSlots(
  params: FilterAvailableTimeSlotsParams,
): AvailabilityTimeSlot[] {
  const { candidates, occupiedIntervals, now } = params;
  const nowMs = now.getTime();

  return candidates.filter((candidate) => {
    if (candidate.startAt.getTime() <= nowMs) {
      return false;
    }

    return !hasAnyIntervalOverlap(candidate, occupiedIntervals);
  });
}
