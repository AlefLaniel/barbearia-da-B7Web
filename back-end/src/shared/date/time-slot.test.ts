import { describe, expect, it } from 'vitest';
import {
  addDaysToDateString,
  filterAvailableTimeSlots,
  formatInstantInTimeZone,
  formatMinutesToTime,
  generateCandidateTimeSlots,
  getDayOfWeekFromDate,
  getZonedDayBoundsUtc,
  hasAnyIntervalOverlap,
  hasIntervalOverlap,
  isValidDateString,
  isValidTimeString,
  parseTimeToMinutes,
  zonedDateTimeToUtc,
} from './time-slot.js';

const SAO_PAULO_TZ = 'America/Sao_Paulo';

describe('time-slot utilities (Unidade Pura)', () => {
  describe('validação e parsing de datas e horários', () => {
    it('deve validar datas civis reais no formato YYYY-MM-DD (incluindo anos bissextos)', () => {
      expect(isValidDateString('2026-12-21')).toBe(true);
      expect(isValidDateString('2024-02-29')).toBe(true);

      expect(isValidDateString('2026-02-29')).toBe(false);
      expect(isValidDateString('2026-04-31')).toBe(false);
      expect(isValidDateString('2026-13-01')).toBe(false);
      expect(isValidDateString('2026-00-10')).toBe(false);
      expect(isValidDateString('21/12/2026')).toBe(false);
      expect(isValidDateString('2026-1-5')).toBe(false);
    });

    it('deve validar e converter horários HH:mm para minutos e vice-versa', () => {
      expect(isValidTimeString('00:00')).toBe(true);
      expect(isValidTimeString('09:30')).toBe(true);
      expect(isValidTimeString('23:59')).toBe(true);
      expect(isValidTimeString('24:00')).toBe(false);
      expect(isValidTimeString('9:30')).toBe(false);
      expect(isValidTimeString('12:60')).toBe(false);

      expect(parseTimeToMinutes('00:00')).toBe(0);
      expect(parseTimeToMinutes('09:30')).toBe(570);
      expect(parseTimeToMinutes('19:00')).toBe(1140);

      expect(formatMinutesToTime(0)).toBe('00:00');
      expect(formatMinutesToTime(570)).toBe('09:30');
      expect(formatMinutesToTime(1439)).toBe('23:59');

      expect(() => parseTimeToMinutes('25:00')).toThrow();
      expect(() => formatMinutesToTime(-1)).toThrow();
      expect(() => formatMinutesToTime(1440)).toThrow();
    });

    it('deve calcular corretamente o dia da semana (0=Domingo .. 6=Sábado) e adição de dias', () => {
      expect(getDayOfWeekFromDate('2026-12-20')).toBe(0); // Domingo
      expect(getDayOfWeekFromDate('2026-12-21')).toBe(1); // Segunda-feira
      expect(getDayOfWeekFromDate('2026-12-26')).toBe(6); // Sábado

      expect(addDaysToDateString('2026-12-31', 1)).toBe('2027-01-01');
      expect(addDaysToDateString('2024-02-28', 1)).toBe('2024-02-29');
      expect(addDaysToDateString('2026-02-28', 1)).toBe('2026-03-01');
    });
  });

  describe('conversão determinística com fuso horário (BARBERSHOP_TIMEZONE)', () => {
    it('deve converter data e hora em America/Sao_Paulo (UTC-3) para o instante UTC exato', () => {
      const startUtc = zonedDateTimeToUtc('2026-12-21', '09:00', SAO_PAULO_TZ);
      expect(startUtc.toISOString()).toBe('2026-12-21T12:00:00.000Z');

      const lateNightUtc = zonedDateTimeToUtc('2026-12-21', '22:30', SAO_PAULO_TZ);
      expect(lateNightUtc.toISOString()).toBe('2026-12-22T01:30:00.000Z');

      const formattedBack = formatInstantInTimeZone(lateNightUtc, SAO_PAULO_TZ);
      expect(formattedBack).toEqual({
        date: '2026-12-21',
        time: '22:30',
        dayOfWeek: 1,
      });
    });

    it('deve respeitar fusos diferentes (incluindo UTC e fuso com horário de verão como America/New_York)', () => {
      const utcInstant = zonedDateTimeToUtc('2026-12-21', '09:00', 'UTC');
      expect(utcInstant.toISOString()).toBe('2026-12-21T09:00:00.000Z');

      // Inverno em NY (EST = UTC-5)
      const nyWinter = zonedDateTimeToUtc('2026-12-21', '09:00', 'America/New_York');
      expect(nyWinter.toISOString()).toBe('2026-12-21T14:00:00.000Z');

      // Verão em NY (EDT = UTC-4)
      const nySummer = zonedDateTimeToUtc('2026-07-15', '09:00', 'America/New_York');
      expect(nySummer.toISOString()).toBe('2026-07-15T13:00:00.000Z');
    });

    it('deve calcular os limites semiabertos [00:00, 00:00 do dia seguinte) no fuso configurado', () => {
      const bounds = getZonedDayBoundsUtc('2026-12-21', SAO_PAULO_TZ);

      expect(bounds.startAt.toISOString()).toBe('2026-12-21T03:00:00.000Z');
      expect(bounds.endAt.toISOString()).toBe('2026-12-22T03:00:00.000Z');
    });
  });

  describe('geração de slots candidatos e respeito ao closeTime', () => {
    it('deve gerar grade de 30 em 30 min entre 09:00 e 19:00 para serviço de 30 min (último às 18:30)', () => {
      const slots = generateCandidateTimeSlots({
        date: '2026-12-21',
        openTime: '09:00',
        closeTime: '19:00',
        slotIntervalMinutes: 30,
        serviceDurationMinutes: 30,
        timeZone: SAO_PAULO_TZ,
      });

      expect(slots).toHaveLength(20);
      expect(slots[0]?.time).toBe('09:00');
      expect(slots[0]?.startAt.toISOString()).toBe('2026-12-21T12:00:00.000Z');
      expect(slots[0]?.endAt.toISOString()).toBe('2026-12-21T12:30:00.000Z');

      const lastSlot = slots[slots.length - 1];
      expect(lastSlot?.time).toBe('18:30');
      expect(lastSlot?.startAt.toISOString()).toBe('2026-12-21T21:30:00.000Z');
      expect(lastSlot?.endAt.toISOString()).toBe('2026-12-21T22:00:00.000Z');
    });

    it('deve excluir candidatos próximos ao fechamento que ultrapassem closeTime (serviços de 45 e 60 min)', () => {
      const slots45Min = generateCandidateTimeSlots({
        date: '2026-12-21',
        openTime: '17:30',
        closeTime: '19:00',
        slotIntervalMinutes: 30,
        serviceDurationMinutes: 45,
        timeZone: SAO_PAULO_TZ,
      });

      // 17:30->18:15 (ok), 18:00->18:45 (ok), 18:30->19:15 (ultrapassa 19:00!)
      expect(slots45Min.map((slot) => slot.time)).toEqual(['17:30', '18:00']);

      const slots60Min = generateCandidateTimeSlots({
        date: '2026-12-21',
        openTime: '17:30',
        closeTime: '19:00',
        slotIntervalMinutes: 30,
        serviceDurationMinutes: 60,
        timeZone: SAO_PAULO_TZ,
      });

      // 17:30->18:30 (ok), 18:00->19:00 (encaixa exatamente no limite), 18:30->19:30 (ultrapassa!)
      expect(slots60Min.map((slot) => slot.time)).toEqual(['17:30', '18:00']);
    });

    it('deve retornar lista vazia quando a duração do serviço exceder a janela inteira de funcionamento', () => {
      const slots = generateCandidateTimeSlots({
        date: '2026-12-21',
        openTime: '09:00',
        closeTime: '09:45',
        slotIntervalMinutes: 15,
        serviceDurationMinutes: 60,
        timeZone: SAO_PAULO_TZ,
      });

      expect(slots).toEqual([]);
    });
  });

  describe('detecção de sobreposição em intervalos semiabertos [startAt, endAt)', () => {
    const t = (time: string) => zonedDateTimeToUtc('2026-12-21', time, SAO_PAULO_TZ);

    it('deve permitir intervalos contíguos sem conflito ([09:00, 09:30) e [09:30, 10:00))', () => {
      const existing = { startAt: t('09:00'), endAt: t('09:30') };
      const contiguousAfter = { startAt: t('09:30'), endAt: t('10:00') };
      const contiguousBefore = { startAt: t('08:30'), endAt: t('09:00') };

      expect(hasIntervalOverlap(contiguousAfter, existing)).toBe(false);
      expect(hasIntervalOverlap(contiguousBefore, existing)).toBe(false);
    });

    it('deve detectar sobreposição parcial, idêntica, contida e envolvente', () => {
      const existing = { startAt: t('10:00'), endAt: t('11:00') };

      expect(hasIntervalOverlap({ startAt: t('10:00'), endAt: t('11:00') }, existing)).toBe(true);
      expect(hasIntervalOverlap({ startAt: t('09:30'), endAt: t('10:15') }, existing)).toBe(true);
      expect(hasIntervalOverlap({ startAt: t('10:45'), endAt: t('11:30') }, existing)).toBe(true);
      expect(hasIntervalOverlap({ startAt: t('10:15'), endAt: t('10:45') }, existing)).toBe(true);
      expect(hasIntervalOverlap({ startAt: t('09:30'), endAt: t('11:30') }, existing)).toBe(true);

      expect(
        hasAnyIntervalOverlap({ startAt: t('10:30'), endAt: t('11:00') }, [existing]),
      ).toBe(true);
    });

    it('filterAvailableTimeSlots deve remover slots com startAt <= now e slots em conflito', () => {
      const candidates = generateCandidateTimeSlots({
        date: '2026-12-21',
        openTime: '09:00',
        closeTime: '12:00',
        slotIntervalMinutes: 30,
        serviceDurationMinutes: 30,
        timeZone: SAO_PAULO_TZ,
      });

      // Agora são exatamente 09:30 local -> 09:00 (< now) e 09:30 (=== now) devem sair
      const now = t('09:30');
      // Agendamento das 10:30 às 11:15 bloqueia 10:30 e 11:00, mantendo 10:00 e 11:30
      const occupiedIntervals = [{ startAt: t('10:30'), endAt: t('11:15') }];

      const available = filterAvailableTimeSlots({
        candidates,
        occupiedIntervals,
        now,
      });

      expect(available.map((slot) => slot.time)).toEqual(['10:00', '11:30']);
    });
  });
});
