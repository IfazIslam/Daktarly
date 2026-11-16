import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

// The review link carries a long random token. Only its hash is stored, so a copy of the database
// cannot be used to approve anything.
export const newToken = (): string => randomBytes(32).toString("hex");

export const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

export const tokenMatches = (token: unknown, storedHash: unknown): boolean => {
  if (typeof storedHash !== "string" || !/^[0-9a-f]{64}$/.test(storedHash)) return false;
  if (typeof token !== "string" || token.length < 32 || token.length > 128) return false;
  // Both are 32 bytes, compared in constant time.
  return timingSafeEqual(Buffer.from(sha256(token), "hex"), Buffer.from(storedHash, "hex"));
};

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
const LOWER = "abcdefghijkmnopqrstuvwxyz"; // no l
const DIGITS = "23456789"; // no 0 or 1
const pick = (set: string): string => set[randomInt(set.length)];

// A temporary passcode like "Hk7p-Qw3m-Zt9r": easy to read and type, impossible to guess. The person must
// replace it with their own password at the first login.
export const newPasscode = (): string => {
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS)];
  const all = UPPER + LOWER + DIGITS;
  while (chars.length < 12) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  const s = chars.join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
};
