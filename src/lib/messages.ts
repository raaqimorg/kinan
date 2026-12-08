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
  encrypted: 'قفلناها. لا يفتحها إلا صديقك بمفتاحه الخاص',
  decrypted: 'انفتح القفل',
  copied: 'تم النسخ',
  copyFailed: 'لم ينجح النسخ. حدد النص وانسخه يدويا',
  sharedByCopy: 'نسخناه. الصقه في محادثتك مع صديقك',
  noFriend: 'أضف صديقا أولا، بمفتاحه العام',
  noName: 'اكتب اسم صديقك',
  friendAdded: 'حفظنا مفتاح صديقك واخترناه',
  friendKnown: 'هذا المفتاح محفوظ من قبل، فاخترناه',
  friendRemoved: 'حذفنا صديقك',
  nothingToShare: 'اكتب رسالتك واقفلها أولا',
} as const;

export const removeFriendQuestion = (name: string): string => `نحذف ${name} من أصدقائك؟`;

export const shareKeyText = (url: string, publicKeyPem: string): string =>
  `هذا مفتاحي العام في كنان. أضفه عندك لترسل لي رسائل سرية لا يفتحها غيري:\n${url}\n\n${publicKeyPem}`;

export const shareMessageText = (url: string, ciphertext: string): string =>
  `رسالة سرية لك. افتحها بمفتاحك الخاص في كنان:\n${url}\n\n${ciphertext}`;

export const invalidKeyMessage = (error: InvalidKey): string => {
  switch (error.problem) {
    case 'notPem':
      return 'هذا لا يشبه مفتاحا خاصا. المطلوب صيغة PEM تبدأ بالسطر BEGIN PRIVATE KEY';
    case 'pkcs1':
      return 'هذا مفتاح بصيغة PKCS #1، وكنان يقرأ PKCS #8. حوله بهذا الأمر: openssl pkcs8 -topk8 -nocrypt -in key.pem';
    case 'unreadable':
    case 'privateKey':
    case 'weak':
      return 'لم نستطع قراءة المفتاح. تأكد أنه مفتاح RSA خاص، كامل، وبلا كلمة مرور';
  }
};

export const friendKeyMessage = (error: InvalidKey): string => {
  switch (error.problem) {
    case 'notPem':
      return 'هذا لا يشبه مفتاحا عاما. اطلب من صديقك مفتاحه العام كما هو، يبدأ بالسطر BEGIN PUBLIC KEY';
    case 'privateKey':
      return 'هذا مفتاح خاص، وهو سر صاحبه. اطلب من صديقك مفتاحه العام بدلا منه';
    case 'pkcs1':
      return 'هذا مفتاح عام بصيغة PKCS #1، وكنان يقرأ SPKI. حوله بهذا الأمر: openssl rsa -RSAPublicKey_in -in key.pem -pubout';
    case 'unreadable':
      return 'لم نستطع قراءة المفتاح. تأكد أنه مفتاح RSA عام وكامل';
    case 'weak':
      return 'هذا المفتاح قصير وضعيف. اطلب من صديقك مفتاحا من ٢٠٤٨ بت أو أكثر';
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
      return 'لم ينفتح القفل. لم تقفل هذه الرسالة بمفتاحك العام، أو أن النص ناقص';
  }
};
