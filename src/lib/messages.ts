import { toArabicDigits } from './arabic';
import { type InvalidCiphertext, InvalidKey, type KeyPair, MessageTooLong } from './rsa';
import type { KeySource } from './storage';

const SOURCE_NAMES: Readonly<Record<KeySource, string>> = {
  generated: 'مولد',
  pasted: 'ملصق',
};

export const keyLabel = (position: number, source: KeySource): string =>
  `المفتاح ${toArabicDigits(position)} (${SOURCE_NAMES[source]})`;

export const keyFacts = (pair: KeyPair): string =>
  `طوله ${toArabicDigits(pair.modulusBits)} بت، وأسه العام ${toArabicDigits(pair.publicExponent)}، وأطول رسالة يشفرها ${toArabicDigits(pair.maxMessageBytes)} بايت`;

export const byteCount = (bytes: number, maxBytes: number): string =>
  `${toArabicDigits(bytes)} من ${toArabicDigits(maxBytes)} بايت`;

export const STATUS = {
  insecure: 'يحتاج التشفير إلى صفحة آمنة، افتحها عبر https أو localhost',
  generateFailed: 'تعذر توليد المفتاح في هذا المتصفح',
  generating: 'جار توليد المفتاح',
  generated: 'ولد مفتاح جديد واختير',
  added: 'أضيف المفتاح واختير',
  known: 'هذا المفتاح محفوظ من قبل، فاخترته',
  encrypted: 'شفرت الرسالة بالمفتاح العام، ولا يفكها إلا المفتاح الخاص',
  decrypted: 'فكت الرسالة بالمفتاح الخاص',
  copied: 'نسخ',
  copyFailed: 'تعذر النسخ، حدد النص وانسخه بنفسك',
} as const;

export const invalidKeyMessage = (error: InvalidKey): string => {
  switch (error.problem) {
    case 'notPem':
      return 'الصق مفتاحا خاصا بصيغة PEM، يبدأ بالسطر BEGIN PRIVATE KEY';
    case 'pkcs1':
      return 'هذا مفتاح بصيغة PKCS #1، حوله إلى PKCS #8 بالأمر openssl pkcs8 -topk8 -nocrypt -in key.pem';
    case 'unreadable':
      return 'تعذرت قراءة المفتاح، تأكد أنه مفتاح RSA خاص كامل وغير محمي بكلمة مرور';
  }
};

export const encryptErrorMessage = (error: MessageTooLong | InvalidKey): string =>
  error instanceof MessageTooLong
    ? `الرسالة ${toArabicDigits(error.bytes)} بايت، وأطول ما يشفره هذا المفتاح ${toArabicDigits(error.maxBytes)} بايت`
    : invalidKeyMessage(error);

export const decryptErrorMessage = (error: InvalidCiphertext | InvalidKey): string => {
  if (error instanceof InvalidKey) return invalidKeyMessage(error);
  switch (error.problem) {
    case 'notBase64':
      return 'النص المشفر ليس بصيغة Base64';
    case 'undecryptable':
      return 'تعذر فك التشفير، فالرسالة شفرت بمفتاح آخر أو تغير شيء في النص المشفر';
  }
};
