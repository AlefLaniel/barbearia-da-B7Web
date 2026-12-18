import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatDateTime,
  formatDurationMinutes,
  formatLongDate,
  formatTime,
  toIsoDateString,
} from './datetime-formatter';

describe('datetime-formatter', () => {
  describe('formatDate', () => {
    it('formata instância de Date e data YYYY-MM-DD sem deslocamento indevido de dia', () => {
      expect(formatDate(new Date(2026, 11, 21, 14, 30))).toBe('21/12/2026');
      expect(formatDate('2026-12-21')).toBe('21/12/2026');
    });

    it('lança RangeError quando a data informada é inválida ou vazia', () => {
      expect(() => formatDate('')).toThrow(RangeError);
      expect(() => formatDate('data-invalida')).toThrow(RangeError);
      expect(() => formatDate(new Date('invalid'))).toThrow(RangeError);
    });
  });

  describe('formatLongDate', () => {
    it('formata data por extenso em português do Brasil', () => {
      expect(formatLongDate('2026-12-21')).toBe('21 de dezembro de 2026');
    });
  });

  describe('formatTime', () => {
    it('formata horários a partir de Date, ISO string e strings HH:mm / HH:mm:ss', () => {
      expect(formatTime(new Date(2026, 11, 21, 9, 5))).toBe('09:05');
      expect(formatTime('2026-12-21T14:30:00')).toBe('14:30');
      expect(formatTime('09:30')).toBe('09:30');
      expect(formatTime('18:45:00')).toBe('18:45');
    });

    it('rejeita horários fora do intervalo 00:00–23:59', () => {
      expect(() => formatTime('25:00')).toThrow(RangeError);
    });
  });

  describe('formatDateTime', () => {
    it('formata data e hora combinadas no padrão brasileiro', () => {
      expect(formatDateTime(new Date(2026, 11, 21, 14, 30))).toBe(
        '21/12/2026 às 14:30',
      );
      expect(formatDateTime('2026-12-21T09:00:00')).toBe('21/12/2026 às 09:00');
    });
  });

  describe('toIsoDateString', () => {
    it('converte instância de Date para YYYY-MM-DD', () => {
      expect(toIsoDateString(new Date(2026, 11, 21, 14, 30))).toBe(
        '2026-12-21',
      );
    });
  });

  describe('formatDurationMinutes', () => {
    it('formata durações em minutos e horas de forma legível', () => {
      expect(formatDurationMinutes(30)).toBe('30 min');
      expect(formatDurationMinutes(45)).toBe('45 min');
      expect(formatDurationMinutes(60)).toBe('1h');
      expect(formatDurationMinutes(90)).toBe('1h 30min');
    });

    it('rejeita durações não positivas ou não inteiras', () => {
      expect(() => formatDurationMinutes(0)).toThrow(RangeError);
      expect(() => formatDurationMinutes(-30)).toThrow(RangeError);
      expect(() => formatDurationMinutes(15.5)).toThrow(RangeError);
    });
  });
});
