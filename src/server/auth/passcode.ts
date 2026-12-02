import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (pass: string, salt: Buffer, len: number) => Promise<Buffer>;
const KEY_LEN = 64;

/** Hash as `scrypt$<saltB64>$<hashB64>`. */
export async function hashPasscode(pass: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(pass, salt, KEY_LEN);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPasscode(pass: string, stored: string): Promise<boolean> {
  const [algo, saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scryptAsync(pass, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}
