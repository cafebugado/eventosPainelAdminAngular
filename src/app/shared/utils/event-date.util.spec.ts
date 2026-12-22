import {
  formatDateToDisplay,
  formatDateToIso,
  getDayName,
  getMonthRange,
  getPeriodoFromHorario,
  getWeekRange,
  isoDateToDisplay,
  parseEventDate,
} from './event-date.util';

const day = (d: Date) => formatDateToDisplay(d);

describe('event-date.util', () => {
  describe('getWeekRange (segunda a domingo)', () => {
    it('domingo conta como o fim da semana, não o começo', () => {
      const { start, end } = getWeekRange(new Date(2026, 0, 4)); // domingo
      expect(day(start)).toBe('29/12/2025');
      expect(day(end)).toBe('04/01/2026');
    });

    it('semana que atravessa a virada do ano', () => {
      const { start, end } = getWeekRange(new Date(2025, 11, 31)); // quarta
      expect(day(start)).toBe('29/12/2025');
      expect(day(end)).toBe('04/01/2026');
    });

    it('semana que atravessa a virada do mês', () => {
      const { start, end } = getWeekRange(new Date(2026, 2, 1)); // domingo, 1º de março
      expect(day(start)).toBe('23/02/2026');
      expect(day(end)).toBe('01/03/2026');
    });

    it('vai do início da segunda ao fim do domingo', () => {
      const { start, end } = getWeekRange(new Date(2026, 11, 22, 15, 30));
      expect([start.getHours(), start.getMinutes()]).toEqual([0, 0]);
      expect([end.getHours(), end.getMinutes(), end.getSeconds()]).toEqual([23, 59, 59]);
    });
  });

  describe('getMonthRange', () => {
    it('fevereiro de ano bissexto termina no dia 29', () => {
      expect(day(getMonthRange(new Date(2028, 1, 10)).end)).toBe('29/02/2028');
    });

    it('dezembro termina no dia 31, sem passar para o ano seguinte', () => {
      const { start, end } = getMonthRange(new Date(2026, 11, 31));
      expect(day(start)).toBe('01/12/2026');
      expect(day(end)).toBe('31/12/2026');
    });
  });

  describe('conversões', () => {
    it('lê DD/MM/YYYY e volta ao mesmo texto', () => {
      expect(day(parseEventDate('05/01/2026')!)).toBe('05/01/2026');
    });

    it('data impossível não vira outra data', () => {
      expect(parseEventDate('31/02/2026')).toBeNull();
      expect(parseEventDate('29/02/2026')).toBeNull();
      expect(parseEventDate('32/01/2026')).toBeNull();
      expect(parseEventDate('10/13/2026')).toBeNull();
      expect(day(parseEventDate('29/02/2028')!)).toBe('29/02/2028');
    });

    it('data vazia ou em outro formato não vira data', () => {
      expect(parseEventDate('')).toBeNull();
      expect(parseEventDate(null)).toBeNull();
      expect(parseEventDate('2026-01-05')).toBeNull();
    });

    it('ISO para query string e de volta', () => {
      expect(formatDateToIso(new Date(2026, 0, 5))).toBe('2026-01-05');
      expect(isoDateToDisplay('2026-01-05')).toBe('05/01/2026');
      expect(isoDateToDisplay('texto')).toBe('texto');
    });

    it('dia da semana em português', () => {
      expect(getDayName(new Date(2026, 0, 4))).toBe('Domingo');
      expect(getDayName(new Date(2026, 0, 5))).toBe('Segunda');
      expect(getDayName(null)).toBe('');
    });
  });

  describe('getPeriodoFromHorario', () => {
    it.each([
      ['04:59', 'Noturno'],
      ['05:00', 'Matinal'],
      ['11:59', 'Matinal'],
      ['12:00', 'Vespertino'],
      ['17:59', 'Vespertino'],
      ['18:00', 'Noturno'],
      ['00:00', 'Noturno'],
    ])('%s é %s', (horario, periodo) => {
      expect(getPeriodoFromHorario(horario)).toBe(periodo);
    });

    it('horário inválido não define período', () => {
      expect(getPeriodoFromHorario('')).toBeNull();
      expect(getPeriodoFromHorario('x')).toBeNull();
    });
  });
});
