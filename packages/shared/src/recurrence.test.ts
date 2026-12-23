import { describe, expect, it } from 'vitest';
import {
  nextOccurrence,
  occurrenceDate,
  type RecurrenceSeries,
  upcomingOccurrences,
} from './recurrence.js';

const series = (overrides: Partial<RecurrenceSeries> = {}): RecurrenceSeries => ({
  anchorDate: '2027-01-31',
  frequency: 'monthly',
  nextIndex: 0,
  launchedCount: 0,
  endDate: null,
  maxOccurrences: null,
  ...overrides,
});

describe('recorrência', () => {
  it('RN026: dia inexistente usa o último do mês e depois volta ao dia certo', () => {
    expect([0, 1, 2, 3].map((index) => occurrenceDate('2027-01-31', 'monthly', index))).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
    expect(occurrenceDate('2028-02-29', 'annual', 1)).toBe('2029-02-28');
    expect(occurrenceDate('2028-02-29', 'annual', 4)).toBe('2032-02-29');
  });

  it.each([
    ['daily', '2026-12-31'],
    ['weekly', '2027-01-06'],
    ['biweekly', '2027-01-14'],
    ['monthly', '2027-01-30'],
    ['bimonthly', '2027-02-28'],
    ['quarterly', '2027-03-30'],
    ['semiannual', '2027-06-30'],
    ['annual', '2027-12-30'],
  ] as const)('RF096: frequência %s', (frequency, expected) => {
    expect(occurrenceDate('2026-12-30', frequency, 1)).toBe(expected);
  });

  it('RF097: termina na data ou na quantidade', () => {
    expect(upcomingOccurrences(series({ endDate: '2027-03-30' }), '2028-01-01')).toHaveLength(2);
    expect(
      upcomingOccurrences(
        series({ maxOccurrences: 5, launchedCount: 3, nextIndex: 3 }),
        '2030-01-01',
      ).length,
    ).toBe(2);
    expect(nextOccurrence(series({ endDate: '2027-01-30' }))).toBeNull();
    expect(
      nextOccurrence(series({ maxOccurrences: 2, launchedCount: 2, nextIndex: 2 })),
    ).toBeNull();
  });

  it('retomada pula o que ficou na pausa', () => {
    expect(nextOccurrence(series({ nextIndex: 1 }), '2027-04-01')).toEqual({
      index: 3,
      date: '2027-04-30',
    });
  });
});
