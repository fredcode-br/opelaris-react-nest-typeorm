import { describe, expect, it } from 'vitest';
import {
  addDays,
  currentYearMonth,
  dateWithClampedDay,
  lastDayOfMonth,
  parseIsoDate,
  shiftYearMonth,
  todayInTimezone,
} from './dates.js';

describe('lastDayOfMonth', () => {
  it('considera anos bissextos', () => {
    expect(lastDayOfMonth(2028, 2)).toBe(29);
    expect(lastDayOfMonth(2027, 2)).toBe(28);
    expect(lastDayOfMonth(2026, 12)).toBe(31);
    expect(lastDayOfMonth(2026, 4)).toBe(30);
  });
});

describe('dateWithClampedDay (RN022 / RN026)', () => {
  it('usa o último dia quando o dia não existe no mês', () => {
    expect(dateWithClampedDay(2027, 2, 31)).toBe('2027-02-28');
    expect(dateWithClampedDay(2028, 2, 30)).toBe('2028-02-29');
    expect(dateWithClampedDay(2026, 4, 31)).toBe('2026-04-30');
  });

  it('mantém o dia quando ele existe', () => {
    expect(dateWithClampedDay(2026, 12, 5)).toBe('2026-12-05');
  });

  it('rejeita dia ou mês inválidos', () => {
    expect(() => dateWithClampedDay(2026, 13, 1)).toThrow(RangeError);
    expect(() => dateWithClampedDay(2026, 1, 0)).toThrow(RangeError);
  });
});

describe('parseIsoDate', () => {
  it('aceita datas válidas e rejeita inexistentes', () => {
    expect(parseIsoDate('2026-12-14')).toEqual({ year: 2026, month: 12, day: 14 });
    expect(parseIsoDate('2027-02-29')).toBeNull();
    expect(parseIsoDate('14/12/2026')).toBeNull();
  });
});

describe('todayInTimezone', () => {
  it('usa o fuso America/Sao_Paulo por padrão', () => {
    // 02:30 UTC de 15/12 ainda é 14/12 em São Paulo (UTC-3).
    expect(todayInTimezone(undefined, new Date('2026-12-15T02:30:00Z'))).toBe('2026-12-14');
  });
});

describe('shiftYearMonth', () => {
  it('atravessa a virada do ano nos dois sentidos', () => {
    expect(shiftYearMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftYearMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(shiftYearMonth({ year: 2026, month: 6 }, -18)).toEqual({ year: 2024, month: 12 });
    expect(shiftYearMonth({ year: 2026, month: 6 }, 0)).toEqual({ year: 2026, month: 6 });
  });
});

describe('currentYearMonth', () => {
  it('usa o mês de São Paulo, não o de UTC', () => {
    expect(currentYearMonth(undefined, new Date('2027-01-01T02:00:00Z'))).toEqual({
      year: 2026,
      month: 12,
    });
  });
});

describe('addDays', () => {
  it('atravessa meses, anos e anos bissextos', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-01-15', 0)).toBe('2026-01-15');
  });
});
