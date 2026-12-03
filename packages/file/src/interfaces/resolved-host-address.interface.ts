/** Resolved DNS address record returned by lookup functions. */
export interface ResolvedHostAddress {
  /** IPv4 or IPv6 address literal. */
  address: string;
  /** IP family (`4` or `6`). */
  family: number;
}
