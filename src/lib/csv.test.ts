import { describe, expect, it } from 'vitest';
import { escapeCSVCell, toCSV } from './csv';

describe('CSV export', () => {
  it('escapes commas, quotes, and newlines', () => {
    expect(escapeCSVCell('plain')).toBe('plain');
    expect(escapeCSVCell('a,b')).toBe('"a,b"');
    expect(escapeCSVCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCSVCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('prefixes UTF-8 BOM and joins with CRLF', () => {
    const out = toCSV([
      ['Date', 'Amount'],
      ['2026-03-01', 100],
    ]);
    expect(out.startsWith('\uFEFF')).toBe(true);
    expect(out.slice(1)).toBe('Date,Amount\r\n2026-03-01,100');
  });
});
