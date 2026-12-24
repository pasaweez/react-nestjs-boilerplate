import { hash, verify } from '@node-rs/argon2';

// argon2id is the library default. OWASP minimum parameters (ADR-0012).
const options = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string) => hash(password, options);
export const verifyPassword = (data: { password: string; hash: string }) =>
  verify(data.hash, data.password);
