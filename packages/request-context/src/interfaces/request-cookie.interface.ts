/** A name/value pair read from the incoming `Cookie` header. */
export interface RequestCookie {
  /** Cookie name. */
  name: string;

  /** Decoded cookie value. */
  value: string;
}
