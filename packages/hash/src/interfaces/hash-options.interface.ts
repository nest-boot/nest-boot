/**
 * Per-operation options for hashing and verification.
 */
export interface HashOptions {
  /**
   * Optional HKDF domain-separation context (`info` parameter).
   * When omitted, the root pepper derived under the default `"hash"` `info` domain is used.
   */
  context?: string;
}
