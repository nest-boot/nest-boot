/** Explicit signing options take precedence over the corresponding payload claims. */
export interface JwtSignOptions {
  /** Protected JOSE token type. */
  type: string;
  /** Overrides the payload's aud claim. */
  audience?: string;
  /** Overrides the payload's sub claim. */
  subject?: string;
  /** Seconds from signing time. Overrides the payload's exp claim. */
  expiresIn?: number;
}
