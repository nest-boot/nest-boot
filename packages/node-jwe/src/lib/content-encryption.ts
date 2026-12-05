import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  type KeyObject,
  timingSafeEqual,
} from "node:crypto";

import { JWEDecryptionFailed, JWEInvalid } from "../errors.js";
import type { JweEncryptionDescriptor } from "./algorithms.js";
import { isCryptoKey } from "./keys.js";
import { randomBytesSync } from "./random.js";

const MAX_INT32 = 2 ** 32;

/**
 * Encodes the bit length of `byteLength` as an 8-byte unsigned big-endian integer (`AL`).
 * @param byteLength - Byte length of the Additional Authenticated Data.
 * @returns 8-byte big-endian bit-length buffer.
 */
function uint64beBits(byteLength: number): Uint8Array {
  const bitLength = byteLength * 8;
  const high = Math.floor(bitLength / MAX_INT32);
  const low = bitLength >>> 0;
  return new Uint8Array([
    (high >>> 24) & 0xff,
    (high >>> 16) & 0xff,
    (high >>> 8) & 0xff,
    high & 0xff,
    (low >>> 24) & 0xff,
    (low >>> 16) & 0xff,
    (low >>> 8) & 0xff,
    low & 0xff,
  ]);
}

/**
 * Validates an explicit IV or generates a cryptographically random IV for `enc`.
 * @param enc - Content encryption descriptor.
 * @param providedIv - Optional caller-supplied Initialization Vector.
 * @returns Validated or generated Initialization Vector bytes.
 */
function resolveIv(
  enc: JweEncryptionDescriptor,
  providedIv: Uint8Array | undefined,
): Uint8Array {
  const expectedIvBytes = enc.ivBits >> 3;
  if (providedIv !== undefined) {
    if (providedIv.byteLength !== expectedIvBytes) {
      throw new JWEInvalid("Invalid Initialization Vector length");
    }
    return providedIv;
  }
  return randomBytesSync(expectedIvBytes);
}

/**
 * Synchronously encrypts JWE content using `AES-GCM` or `AES-CBC + HMAC-SHA2`.
 * @param enc - Content encryption descriptor.
 * @param plaintext - Plaintext bytes (already compressed when `"zip": "DEF"` is used).
 * @param cek - Content Encryption Key (`Uint8Array` or secret `KeyObject`).
 * @param providedIv - Optional explicit Initialization Vector bytes.
 * @param aad - Additional Authenticated Data bytes.
 * @returns Ciphertext, authentication tag, and initialization vector bytes.
 */
export function encryptContentSync(
  enc: JweEncryptionDescriptor,
  plaintext: Uint8Array,
  cek: KeyObject | Uint8Array,
  providedIv: Uint8Array | undefined,
  aad: Uint8Array,
): { ciphertext: Uint8Array; tag: Uint8Array; iv: Uint8Array } {
  const iv = resolveIv(enc, providedIv);
  const actualCekBits =
    (cek instanceof Uint8Array
      ? cek.byteLength
      : (cek.symmetricKeySize ?? 0)) << 3;
  if (actualCekBits !== enc.cekBits) {
    throw new JWEInvalid(
      `Invalid Content Encryption Key length. Expected ${enc.cekBits} bits, got ${actualCekBits} bits`,
    );
  }

  if (!enc.cbc) {
    const cipher = createCipheriv(enc.cipher, cek, iv, { authTagLength: 16 });
    cipher.setAAD(aad);
    const part1 = cipher.update(plaintext);
    const part2 = cipher.final();
    const ciphertext = new Uint8Array(part1.byteLength + part2.byteLength);
    ciphertext.set(part1, 0);
    ciphertext.set(part2, part1.byteLength);
    const tag = new Uint8Array(cipher.getAuthTag());
    return { ciphertext, tag, iv };
  }

  const rawCek = cek instanceof Uint8Array ? cek : new Uint8Array(cek.export());
  const halfBytes = enc.cekBits >> 4;
  const macKey = rawCek.subarray(0, halfBytes);
  const encKey = rawCek.subarray(halfBytes);
  const cipher = createCipheriv(enc.cipher, encKey, iv);
  const part1 = cipher.update(plaintext);
  const part2 = cipher.final();
  const ciphertext = new Uint8Array(part1.byteLength + part2.byteLength);
  ciphertext.set(part1, 0);
  ciphertext.set(part2, part1.byteLength);

  const hmac = createHmac(enc.hmacDigest, macKey);
  hmac.update(aad);
  hmac.update(iv);
  hmac.update(ciphertext);
  hmac.update(uint64beBits(aad.byteLength));
  const fullMac = hmac.digest();
  const tag = new Uint8Array(
    fullMac.buffer,
    fullMac.byteOffset,
    halfBytes,
  ).slice();
  return { ciphertext, tag, iv };
}

/**
 * Asynchronously encrypts JWE content, using `node:crypto` for `Uint8Array` CEKs
 * and `crypto.subtle` for non-extractable `AES-GCM` `CryptoKey` CEKs.
 * @param enc - Content encryption descriptor.
 * @param plaintext - Plaintext bytes (already compressed when `"zip": "DEF"` is used).
 * @param cek - Raw Content Encryption Key bytes or non-extractable `AES-GCM` `CryptoKey`.
 * @param providedIv - Optional explicit Initialization Vector bytes.
 * @param aad - Additional Authenticated Data bytes.
 * @returns Ciphertext, authentication tag, and initialization vector bytes.
 */
export async function encryptContentAsync(
  enc: JweEncryptionDescriptor,
  plaintext: Uint8Array,
  cek: CryptoKey | KeyObject | Uint8Array,
  providedIv: Uint8Array | undefined,
  aad: Uint8Array,
): Promise<{ ciphertext: Uint8Array; tag: Uint8Array; iv: Uint8Array }> {
  if (!isCryptoKey(cek)) {
    return encryptContentSync(enc, plaintext, cek, providedIv, aad);
  }
  const iv = resolveIv(enc, providedIv);
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: iv as Uint8Array<ArrayBuffer>,
        additionalData: aad as Uint8Array<ArrayBuffer>,
        tagLength: 128,
      },
      cek,
      plaintext as Uint8Array<ArrayBuffer>,
    ),
  );
  return {
    ciphertext: encrypted.slice(0, -16),
    tag: encrypted.slice(-16),
    iv,
  };
}

/**
 * Synchronously decrypts and authenticates JWE content using `AES-GCM` or `AES-CBC + HMAC-SHA2`.
 * @param enc - Content encryption descriptor.
 * @param cek - Raw Content Encryption Key bytes.
 * @param ciphertext - Ciphertext bytes.
 * @param iv - Initialization Vector bytes.
 * @param tag - Authentication Tag bytes.
 * @param aad - Additional Authenticated Data bytes.
 * @returns Decrypted plaintext bytes.
 */
export function decryptContentSync(
  enc: JweEncryptionDescriptor,
  cek: KeyObject | Uint8Array,
  ciphertext: Uint8Array,
  iv: Uint8Array | undefined,
  tag: Uint8Array | undefined,
  aad: Uint8Array,
): Uint8Array {
  if (!iv) {
    throw new JWEInvalid("JWE Initialization Vector missing");
  }
  if (!tag) {
    throw new JWEInvalid("JWE Authentication Tag missing");
  }
  if (!enc.cbc && tag.byteLength !== 16) {
    throw new JWEInvalid("Invalid Authentication Tag length");
  }
  if (iv.byteLength !== enc.ivBits >> 3) {
    throw new JWEInvalid("Invalid Initialization Vector length");
  }
  const actualCekBits =
    (cek instanceof Uint8Array
      ? cek.byteLength
      : (cek.symmetricKeySize ?? 0)) << 3;
  if (actualCekBits !== enc.cekBits) {
    throw new JWEInvalid(
      `Invalid Content Encryption Key length. Expected ${enc.cekBits} bits, got ${actualCekBits} bits`,
    );
  }

  if (!enc.cbc) {
    try {
      const decipher = createDecipheriv(enc.cipher, cek, iv, {
        authTagLength: 16,
      });
      decipher.setAAD(aad);
      decipher.setAuthTag(tag);
      const part1 = decipher.update(ciphertext);
      const part2 = decipher.final();
      const out = new Uint8Array(part1.byteLength + part2.byteLength);
      out.set(part1, 0);
      out.set(part2, part1.byteLength);
      return out;
    } catch {
      throw new JWEDecryptionFailed();
    }
  }

  const rawCek = cek instanceof Uint8Array ? cek : new Uint8Array(cek.export());
  const halfBytes = enc.cekBits >> 4;
  if (tag.byteLength !== halfBytes) {
    throw new JWEDecryptionFailed();
  }
  const macKey = rawCek.subarray(0, halfBytes);
  const encKey = rawCek.subarray(halfBytes);

  const hmac = createHmac(enc.hmacDigest, macKey);
  hmac.update(aad);
  hmac.update(iv);
  hmac.update(ciphertext);
  hmac.update(uint64beBits(aad.byteLength));
  const expectedTag = hmac.digest().subarray(0, halfBytes);

  try {
    if (timingSafeEqual(tag, expectedTag)) {
      const decipher = createDecipheriv(enc.cipher, encKey, iv);
      const part1 = decipher.update(ciphertext);
      const part2 = decipher.final();
      const out = new Uint8Array(part1.byteLength + part2.byteLength);
      out.set(part1, 0);
      out.set(part2, part1.byteLength);
      return out;
    }
  } catch {
    // Fall through to uniform JWEDecryptionFailed
  }
  throw new JWEDecryptionFailed();
}

/**
 * Asynchronously decrypts and authenticates JWE content, supporting non-extractable `AES-GCM` `CryptoKey`s.
 * @param enc - Content encryption descriptor.
 * @param cek - Raw Content Encryption Key bytes or non-extractable `AES-GCM` `CryptoKey`.
 * @param ciphertext - Ciphertext bytes.
 * @param iv - Initialization Vector bytes.
 * @param tag - Authentication Tag bytes.
 * @param aad - Additional Authenticated Data bytes.
 * @returns Decrypted plaintext bytes.
 */
export async function decryptContentAsync(
  enc: JweEncryptionDescriptor,
  cek: CryptoKey | KeyObject | Uint8Array,
  ciphertext: Uint8Array,
  iv: Uint8Array | undefined,
  tag: Uint8Array | undefined,
  aad: Uint8Array,
): Promise<Uint8Array> {
  if (!isCryptoKey(cek)) {
    return decryptContentSync(enc, cek, ciphertext, iv, tag, aad);
  }
  if (!iv) {
    throw new JWEInvalid("JWE Initialization Vector missing");
  }
  if (!tag) {
    throw new JWEInvalid("JWE Authentication Tag missing");
  }
  if (tag.byteLength !== 16) {
    throw new JWEInvalid("Invalid Authentication Tag length");
  }
  if (iv.byteLength !== enc.ivBits >> 3) {
    throw new JWEInvalid("Invalid Initialization Vector length");
  }
  const combined = new Uint8Array(ciphertext.byteLength + tag.byteLength);
  combined.set(ciphertext, 0);
  combined.set(tag, ciphertext.byteLength);
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: iv as Uint8Array<ArrayBuffer>,
          additionalData: aad as Uint8Array<ArrayBuffer>,
          tagLength: 128,
        },
        cek,
        combined,
      ),
    );
  } catch {
    throw new JWEDecryptionFailed();
  }
}
