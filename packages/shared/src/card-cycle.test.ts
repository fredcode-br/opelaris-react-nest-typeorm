import { describe, expect, it } from 'vitest';
import {
  dueDateFor,
  installmentInvoices,
  invoiceAtOrdinalAfter,
  invoiceDueInSameMonth,
  invoiceForDate,
  invoiceOrdinalAfter,
  nextDayOfMonthAfter,
  type CycleSegment,
} from './card-cycle.js';

const cycle = (closingDay: number, dueDay: number, appliesAfter: string | null = null) => ({
  closingDay,
  dueDay,
  appliesAfter,
});

describe('ciclo do cartão', () => {
  it('fecha no dia informado e vence depois do fechamento', () => {
    expect(invoiceForDate([cycle(25, 5)], '2026-12-14')).toEqual({
      closingDate: '2026-12-25',
      dueDate: '2027-01-05',
    });
    expect(invoiceForDate([cycle(3, 10)], '2026-12-14')).toEqual({
      closingDate: '2027-01-03',
      dueDate: '2027-01-10',
    });
  });

  it('RN022: compra no dia do fechamento entra na fatura seguinte', () => {
    expect(invoiceForDate([cycle(25, 5)], '2026-12-24').closingDate).toBe('2026-12-25');
    expect(invoiceForDate([cycle(25, 5)], '2026-12-25').closingDate).toBe('2027-01-25');
  });

  it('RN022: dia inexistente usa o último dia do mês', () => {
    expect(nextDayOfMonthAfter(31, '2027-02-01')).toBe('2027-02-28');
    expect(nextDayOfMonthAfter(31, '2028-02-01')).toBe('2028-02-29');
    expect(nextDayOfMonthAfter(31, '2027-02-28')).toBe('2027-03-31');
    // Fechamento no dia 30 e vencimento no 31 em fevereiro: vence em março, nunca no mesmo dia.
    expect(dueDateFor('2027-02-28', 31)).toBe('2027-03-31');
  });

  it('CT012: três parcelas aparecem em três ciclos seguidos', () => {
    expect(installmentInvoices([cycle(10, 17)], '2026-12-14', 3)).toEqual([
      { closingDate: '2027-01-10', dueDate: '2027-01-17' },
      { closingDate: '2027-02-10', dueDate: '2027-02-17' },
      { closingDate: '2027-03-10', dueDate: '2027-03-17' },
    ]);
  });

  it('correção do ciclo: encontra a fatura que vence no mesmo mês', () => {
    // Cadastrado como 15/10 e corrigido para 5/10: a de 10/12 fechava em 15/11, fecha em 05/12.
    expect(invoiceDueInSameMonth([cycle(5, 10)], '2026-12-10')).toEqual({
      closingDate: '2026-12-05',
      dueDate: '2026-12-10',
    });
    // Vencimento antes do fechamento no mês, e virada de ano.
    expect(invoiceDueInSameMonth([cycle(25, 5)], '2027-01-28')).toEqual({
      closingDate: '2026-12-25',
      dueDate: '2027-01-05',
    });
    // Fevereiro sem vencimento (fecha 28/02, vence 31/03): usa a seguinte.
    expect(invoiceDueInSameMonth([cycle(30, 31)], '2027-02-15').dueDate).toBe('2027-03-31');
  });

  describe('Q-16 / RN023: mudança de ciclo', () => {
    const before = cycle(20, 28);

    it('"a partir da próxima": a fatura aberta mantém as datas', () => {
      // Aberta fecha em 20/12; o novo ciclo (dia 10) vale depois dela.
      const segments: CycleSegment[] = [before, cycle(10, 17, '2026-12-20')];
      expect(invoiceForDate(segments, '2026-12-14').closingDate).toBe('2026-12-20');
      expect(invoiceForDate(segments, '2026-12-20').closingDate).toBe('2027-01-10');
      expect(installmentInvoices(segments, '2026-12-01', 3).map((i) => i.closingDate)).toEqual([
        '2026-12-20',
        '2027-01-10',
        '2027-02-10',
      ]);
    });

    it('"já na atual": a fatura aberta passa a seguir o novo ciclo', () => {
      // Hoje = 14/12. A antiga fecharia em 20/12; com fechamento dia 10, o próximo
      // fechamento depois de hoje é 10/01.
      const segments: CycleSegment[] = [before, cycle(10, 17, '2026-12-14')];
      expect(invoiceForDate(segments, '2026-11-25')).toEqual({
        closingDate: '2027-01-10',
        dueDate: '2027-01-17',
      });
      // Faturas já fechadas não mudam.
      expect(invoiceForDate(segments, '2026-11-01').closingDate).toBe('2026-11-20');
    });

    it('reposiciona faturas pela ordem na sequência', () => {
      const old = [before];
      const updated: CycleSegment[] = [before, cycle(10, 17, '2026-12-14')];
      expect(invoiceOrdinalAfter(old, '2026-12-14', '2026-12-20')).toBe(1);
      expect(invoiceOrdinalAfter(old, '2026-12-14', '2027-02-20')).toBe(3);
      expect(invoiceAtOrdinalAfter(updated, '2026-12-14', 3).closingDate).toBe('2027-03-10');
    });
  });
});
