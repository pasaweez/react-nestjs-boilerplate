// argon2id through Better Auth's emailAndPassword.password.{hash,verify}. OWASP minimum: m=19456 KiB, t=2, p=1.
import { hash, verify, Algorithm } from "@node-rs/argon2";
const opts = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
export const hashPassword = (password: string) => hash(password, opts);
export const verifyPassword = ({ password, hash: h }: { password: string; hash: string }) => verify(h, password);
