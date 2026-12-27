import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

function key() {
  const value = process.env.APP_DATA_KEY;
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) throw new Error("APP_DATA_KEY gerekli.");
  return Buffer.from(value, "hex");
}

export function seal(value: string, purpose: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), nonce);
  cipher.setAAD(Buffer.from(purpose));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString("base64url");
}

export function unseal(value: string, purpose: string) {
  const data = Buffer.from(value, "base64url");
  const cipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
  cipher.setAAD(Buffer.from(purpose));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString("utf8");
}

export function studentHash(value: string) {
  return createHmac("sha256", key()).update("student_number\0").update(value).digest("hex");
}

// Shared course accounts must never see the delivery address.
export function courseAlias(eventId: string, email: string) {
  const id = createHmac("sha256", key()).update("course_email\0").update(eventId).update("\0").update(email).digest("hex");
  return id.slice(0, 40) + "@students.gamejam.example.test";
}
