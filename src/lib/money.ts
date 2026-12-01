/**
 * Money helpers. All amounts are integer cents.
 */

/** Parse user input ("1.234,56", "1,234.56", "1234.5", "R$ 10") into cents. Returns null if invalid. */
export function parseMoney(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') return Number.isFinite(input) ? Math.round(input * 100) : null;
  let s = input.trim().replace(/[^\d.,-]/g, '');
  if (!s || s === '-' ) return null;
  const negative = s.startsWith('-');
  s = s.replace(/-/g, '');
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let intPart = s;
  let decPart = '';
  if (lastComma >= 0 && lastDot >= 0) {
    const sep = lastComma > lastDot ? lastComma : lastDot;
    intPart = s.slice(0, sep);
    decPart = s.slice(sep + 1);
  } else if (lastComma >= 0) {
    // A single comma is treated as the decimal separator (pt-BR style): "10,5" = 10.50
    const parts = s.split(',');
    if (parts.length === 2) {
      intPart = parts[0];
      decPart = parts[1];
    } else {
      intPart = parts.join('');
    }
  } else if (lastDot >= 0) {
    const parts = s.split('.');
    if (parts.length === 2) {
      intPart = parts[0];
      decPart = parts[1];
    } else {
      intPart = parts.join('');
    }
  }
  intPart = intPart.replace(/[.,]/g, '');
  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(decPart)) return null;
  if (decPart.length > 2) {
    // round to cents
    const n = Number(`${intPart || '0'}.${decPart}`);
    if (!Number.isFinite(n)) return null;
    return (negative ? -1 : 1) * Math.round(n * 100);
  }
  const cents = Number(intPart || '0') * 100 + Number((decPart + '00').slice(0, 2));
  if (!Number.isFinite(cents)) return null;
  return negative ? -cents : cents;
}

/** cents -> plain decimal string for inputs (e.g. 123456 -> "1234.56") */
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  return (cents / 100).toFixed(2);
}

export function formatMoney(cents: number, currency = 'BRL', locale = 'pt-BR'): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
  } catch {
    return (cents / 100).toFixed(2);
  }
}

/** Split a total into n integer-cent parts that sum exactly to total (remainder goes to the first parts). */
export function splitAmount(total: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(total / n);
  const remainder = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < remainder ? 1 : 0));
}

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
