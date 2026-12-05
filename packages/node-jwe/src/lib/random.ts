import { randomFillSync } from "node:crypto";

const POOL_SIZE = 4096;

const pool = Buffer.alloc(POOL_SIZE);
let poolOffset = POOL_SIZE;

/**
 * Generates `byteLength` cryptographically strong random bytes (`byteLength <= 4096`),
 * amortizing OpenSSL `RAND_bytes` boundary crossings via a zero-on-read buffer pool.
 * @param byteLength - Number of random bytes to generate.
 * @returns Fresh `Uint8Array` populated with CSPRNG bytes.
 */
export function randomBytesSync(byteLength: number): Uint8Array {
  if (poolOffset + byteLength > POOL_SIZE) {
    randomFillSync(pool);
    poolOffset = 0;
  }
  const out = new Uint8Array(byteLength);
  out.set(pool.subarray(poolOffset, poolOffset + byteLength));
  pool.fill(0, poolOffset, poolOffset + byteLength);
  poolOffset += byteLength;
  return out;
}
