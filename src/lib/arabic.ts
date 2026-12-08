const arabicDigits = new Intl.NumberFormat('ar', { numberingSystem: 'arab', useGrouping: false });

export const toArabicDigits = (n: number): string => arabicDigits.format(n);
