import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const parameters = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };
const format = "scrypt-v1";
const saltLength = 16;
const keyLength = 32;
const dummySalt = Buffer.alloc(saltLength);
const dummyKey = Buffer.alloc(keyLength);

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, parameters, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function validNewPassword(password: string): boolean {
  return password.length >= 12 && Buffer.byteLength(password, "utf8") <= 256;
}

export async function hashPassword(password: string): Promise<string> {
  if (!validNewPassword(password)) throw new Error("Password must contain at least 12 characters and at most 256 bytes");
  const salt = randomBytes(saltLength);
  const key = await derive(password, salt);
  return `${format}$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string | null | undefined): Promise<boolean> {
  if (Buffer.byteLength(password, "utf8") > 256) return false;
  const match = /^scrypt-v1\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(storedHash ?? "");
  const salt = match ? Buffer.from(match[1], "hex") : dummySalt;
  const expected = match ? Buffer.from(match[2], "hex") : dummyKey;
  const actual = await derive(password, salt);
  const matches = timingSafeEqual(expected, actual);
  return match !== null && matches;
}
