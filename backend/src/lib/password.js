import argon2 from 'argon2';

// OWASP Argon2id baseline parameters: 19 MiB memory, 2 iterations, 1 lane
const ARGON2_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
});

export async function hashPassword(plainPassword) {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash, plainPassword) {
  if (!passwordHash || typeof plainPassword !== 'string') {
    return false;
  }
  try {
    return await argon2.verify(passwordHash, plainPassword);
  } catch {
    return false;
  }
}
