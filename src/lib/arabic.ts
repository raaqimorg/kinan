const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const toArabicDigits = (n: number): string =>
  String(n).replaceAll(/\d/gu, (digit) => ARABIC_INDIC_DIGITS.charAt(Number(digit)));
