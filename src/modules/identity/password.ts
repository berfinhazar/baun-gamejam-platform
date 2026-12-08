import { hash, verify } from "@node-rs/argon2";

export function hashPassword(password: string) {
  return hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
}

export function verifyPassword({ hash: digest, password }: { hash: string; password: string }) {
  return verify(digest, password);
}
