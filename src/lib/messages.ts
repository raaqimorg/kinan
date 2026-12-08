import { toArabicDigits } from './arabic';
import { type InvalidCiphertext, InvalidKey, MessageTooLong } from './rsa';
import type { KeySource } from './storage';

export const keyLabel = (position: number, source: KeySource): string =>
  source === 'pasted'
    ? `مفتاح ${toArabicDigits(position)} (مستورد)`
    : `مفتاح ${toArabicDigits(position)}`;

export const byteCount = (bytes: number, maxBytes: number): string =>
  `${toArabicDigits(bytes)} من ${toArabicDigits(maxBytes)} بايت`;

export const STATUS = {
  insecure: 'التشفير لا يعمل إلا في صفحة آمنة. افتح كنان عبر https أو localhost',
  generateFailed: 'لم يستطع هذا المتصفح صنع مفتاح. جرب متصفحا حديثا',
  generating: 'نبحث عن عددين أوليين كبيرين…',
  generated: 'مفتاحك الجديد جاهز',
  added: 'أضفنا مفتاحك واخترناه',
  known: 'هذا المفتاح عندك من قبل، فاخترناه',
  encrypted: 'قفلناها. لا يفتحها إلا مفتاحك الخاص',
  decrypted: 'انفتح القفل',
  copied: 'تم النسخ',
  copyFailed: 'لم ينجح النسخ. حدد النص وانسخه يدويا',
} as const;

export const invalidKeyMessage = (error: InvalidKey): string => {
  switch (error.problem) {
    case 'notPem':
      return 'هذا لا يشبه مفتاحا خاصا. المطلوب صيغة PEM تبدأ بالسطر BEGIN PRIVATE KEY';
    case 'pkcs1':
      return 'هذا مفتاح بصيغة PKCS #1، وكنان يقرأ PKCS #8. حوله بهذا الأمر: openssl pkcs8 -topk8 -nocrypt -in key.pem';
    case 'unreadable':
      return 'لم نستطع قراءة المفتاح. تأكد أنه مفتاح RSA خاص، كامل، وبلا كلمة مرور';
  }
};

export const encryptErrorMessage = (error: MessageTooLong | InvalidKey): string =>
  error instanceof MessageTooLong
    ? `الرسالة ${toArabicDigits(error.bytes)} بايت، والحد ${toArabicDigits(error.maxBytes)} بايت. اختصرها قليلا`
    : invalidKeyMessage(error);

export const decryptErrorMessage = (error: InvalidCiphertext | InvalidKey): string => {
  if (error instanceof InvalidKey) return invalidKeyMessage(error);
  switch (error.problem) {
    case 'notBase64':
      return 'هذا ليس نصا مشفرا. الصقه كما نسخته، بصيغة Base64';
    case 'undecryptable':
      return 'لم ينفتح القفل. اختر المفتاح الذي شفرها، أو تأكد أن النص كامل';
  }
};
