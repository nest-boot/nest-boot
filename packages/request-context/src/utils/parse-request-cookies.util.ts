import { parseCookie } from "cookie";

import type { RequestCookie } from "../interfaces/request-cookie.interface.js";
import { isSerializableCookie } from "./is-serializable-cookie.util.js";

/**
 * Returns serializable cookies parsed from the request header.
 * @param header - Raw Cookie header value.
 * @returns Serializable cookies parsed from the request header.
 */
export function parseRequestCookies(
  header: string | undefined,
): RequestCookie[] {
  if (!header) {
    return [];
  }

  return header.split(";").flatMap((pair) =>
    Object.entries(parseCookie(pair))
      .filter((entry): entry is [string, string] => entry[1] !== undefined)
      .flatMap(([name, value]) => {
        const cookie = { name, value };

        return isSerializableCookie(cookie) ? [cookie] : [];
      }),
  );
}
