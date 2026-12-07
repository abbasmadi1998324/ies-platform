import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * كلمات المرور: scrypt مع ملح عشوائي لكل مستخدم. لا تُخزن كلمة المرور نفسها أبداً.
 * الصيغة المخزنة: scrypt$N$r$p$salt(base64)$hash(base64)
 */

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;
const MAXMEM = 64 * 1024 * 1024;

function scrypt(password: string, salt: Buffer, keylen: number, opts: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) =>
    scryptCb(password.normalize("NFKC"), salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64");
  const key = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: MAXMEM });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** تحقق وهمي لموازنة زمن الاستجابة عند عدم وجود المستخدم */
let dummy: string | null = null;
export async function burnPasswordCheck(password: string) {
  dummy ??= await hashPassword("dummy-password-for-timing");
  await verifyPassword(password, dummy);
}

export const PASSWORD_MIN = 8;

const COMMON = ["password", "password1", "12345678", "123456789", "qwertyui", "qwerty123", "11111111", "iraq1234", "abcd1234"];

/** قواعد كلمة المرور — تُعاد رسالة الخطأ أو null */
export function passwordProblem(password: string, phoneE164?: string | null): string | null {
  if (password.length < PASSWORD_MIN) return `كلمة المرور ${PASSWORD_MIN} أحرف على الأقل.`;
  if (password.length > 128) return "كلمة المرور طويلة جداً.";
  if (/^\d+$/.test(password)) return "لا تستخدم أرقاماً فقط؛ أضف حروفاً.";
  if (/^(.)\1+$/.test(password)) return "كلمة المرور ضعيفة جداً.";
  if (COMMON.includes(password.toLowerCase())) return "كلمة المرور شائعة جداً.";
  const digits = password.replace(/\D/g, "");
  if (phoneE164 && digits.length >= 7 && phoneE164.includes(digits.replace(/^0/, ""))) return "لا تستخدم رقم هاتفك ككلمة مرور.";
  return null;
}

/** كلمة مرور مؤقتة تُعرض مرة واحدة للإدارة عند إعادة التعيين */
export function temporaryPassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(12), (b) => alphabet[b % alphabet.length]).join("");
}
