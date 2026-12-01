import { makeSignature } from "better-auth/crypto";

/**
 * Returns cookie value with its HMAC signature appended.
 * @param value - Value to inspect or transform.
 * @param secret - Secret used to sign authentication data.
 * @returns Cookie value with its HMAC signature appended.
 */
export async function createSignedCookieValue(
  value: string,
  secret: string,
): Promise<string> {
  const signature = await makeSignature(value, secret);
  return `${value}.${signature}`;
}
