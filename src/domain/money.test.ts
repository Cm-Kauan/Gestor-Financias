import { describe, expect, it } from 'vitest';
import { formatMinor, minorToInput, parseMoneyToMinor, parseSignedMoneyToMinor, signedMinorToInput } from './money';

describe('parseMoneyToMinor', () => {
  it.each([
    ['1.234,56', 123456],
    ['1234,56', 123456],
    ['1234,5', 123450],
    ['R$ 89,90', 8990],
    ['12.50', 1250],
    ['1.234', 123400],
    ['1.234.567,89', 123456789],
    ['0,01', 1],
    ['10', 1000],
    ['0,10', 10],
    ['  45 ', 4500],
    // 0,1 + 0,2 em ponto flutuante daria 0.30000000000000004; aqui é exato.
    ['0,30', 30],
  ])('%s -> %i centavos', (input, expected) => {
    expect(parseMoneyToMinor(input)).toBe(expected);
  });

  it.each(['', 'abc', '0', '0,00', '-5', '1,234', '12,345', '1.23.4', '1,2,3', '12.345,6.7'])(
    'rejeita %j',
    (input) => {
      expect(parseMoneyToMinor(input)).toBeNull();
    },
  );
});

describe('formatMinor / minorToInput', () => {
  it('formata em reais', () => {
    // Intl usa espaço não separável entre "R$" e o número.
    expect(formatMinor(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56');
    expect(formatMinor(5).replace(/\s/g, ' ')).toBe('R$ 0,05');
  });
  it('volta ao formato de edição sem perder centavos', () => {
    expect(minorToInput(123456)).toBe('1234,56');
    expect(minorToInput(5)).toBe('0,05');
    expect(parseMoneyToMinor(minorToInput(98765))).toBe(98765);
  });
});

describe('parseSignedMoneyToMinor', () => {
  it.each([
    ['', 0],
    ['0', 0],
    ['0,00', 0],
    ['-0', 0],
    ['1.500,00', 150000],
    ['-1.500,00', -150000],
    ['−89,90', -8990],
    ['R$ -10', -1000],
  ])('%j -> %i', (input, expected) => {
    expect(parseSignedMoneyToMinor(input)).toBe(expected);
  });
  it.each(['abc', '--5', '1,234', '-'])('rejeita %j', (input) => {
    expect(parseSignedMoneyToMinor(input)).toBeNull();
  });
  it('ida e volta com sinal', () => {
    expect(signedMinorToInput(-123456)).toBe('-1234,56');
    expect(parseSignedMoneyToMinor(signedMinorToInput(-123456))).toBe(-123456);
    expect(signedMinorToInput(0)).toBe('0,00');
  });
});
