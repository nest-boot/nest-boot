import { randomFillSync } from "node:crypto";

const POOL_SIZE = 4096;

const pool = new Uint8Array(POOL_SIZE);
let poolOffset = POOL_SIZE;

/**
 * Generates `byteLength` cryptographically strong random bytes, amortizing
 * OpenSSL `RAND_bytes` boundary crossings via a zero-on-read `Uint8Array` pool.
 * @param byteLength - Number of random bytes to generate.
 * @returns Fresh `Uint8Array` populated with CSPRNG bytes.
 */
export function randomBytesSync(byteLength: number): Uint8Array {
  if (byteLength > POOL_SIZE) {
    return randomFillSync(new Uint8Array(byteLength));
  }
  if (poolOffset + byteLength > POOL_SIZE) {
    randomFillSync(pool);
    poolOffset = 0;
  }
  const out = pool.slice(poolOffset, poolOffset + byteLength);
  pool.fill(0, poolOffset, poolOffset + byteLength);
  poolOffset += byteLength;
  return out;
}
