/** Minimal JWT claim set signed and verified for storage download links. */
export interface FileJwtPayload {
  /** Expiration timestamp in seconds since the Unix epoch. */
  exp?: number;
  [propName: string]: unknown;
}
