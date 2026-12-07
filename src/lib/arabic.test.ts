import { describe, expect, it } from 'vitest';
import { toArabicDigits } from './arabic';

describe('toArabicDigits', () => {
  it('writes every digit in Arabic-Indic numerals', () => {
    expect(toArabicDigits(0)).toBe('٠');
    expect(toArabicDigits(1234567890)).toBe('١٢٣٤٥٦٧٨٩٠');
  });
});
