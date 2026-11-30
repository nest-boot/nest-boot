import { parseCookie, stringifyCookie, stringifySetCookie } from "cookie";

import { getHttpRequest, getWritableHttpResponse } from "./http-context.js";
import type { CookieDeleteOptions } from "./interfaces/cookie-delete-options.interface.js";
import type { CookieOptions } from "./interfaces/cookie-options.interface.js";
import type { CookieStore } from "./interfaces/cookie-store.interface.js";
import type { RequestCookie } from "./interfaces/request-cookie.interface.js";
import type { ResponseCookie } from "./interfaces/response-cookie.interface.js";
import type { WritableHttpResponseLike } from "./types/writable-http-response-like.type.js";

/**
 * Returns a request-scoped cookie store for the current HTTP request.
 * Read operations use a snapshot of the incoming cookies, while write
 * operations append independent `Set-Cookie` values to the current response.
 * @returns A synchronous cookie store for the current request
 * @throws {Error} when called outside an HTTP request context
 */
export function cookies(): CookieStore {
  const request = getHttpRequest("cookies");
  const cookieHeader = getHeader(request.headers, "cookie");

  return new RequestCookieStore(cookieHeader);
}

class RequestCookieStore implements CookieStore {
  private readonly entries: RequestCookie[];

  constructor(header: string | undefined) {
    this.entries = parseRequestCookies(header);
  }

  get(name: string): RequestCookie | undefined {
    return this.entries.find((cookie) => cookie.name === name);
  }

  getAll(name?: string): RequestCookie[] {
    return name === undefined
      ? [...this.entries]
      : this.entries.filter((cookie) => cookie.name === name);
  }

  has(name: string): boolean {
    return this.entries.some((cookie) => cookie.name === name);
  }

  set(name: string, value: string, options?: CookieOptions): this;
  set(cookie: ResponseCookie): this;
  set(
    nameOrCookie: ResponseCookie | string,
    value?: string,
    options: CookieOptions = {},
  ): this {
    const cookie =
      typeof nameOrCookie === "string"
        ? { name: nameOrCookie, value: value ?? "", ...options }
        : nameOrCookie;

    appendSetCookie(
      getWritableHttpResponse(),
      stringifySetCookie(normalizeResponseCookie(cookie)),
    );

    return this;
  }

  delete(nameOrOptions: CookieDeleteOptions | string): this {
    const { name, ...options } =
      typeof nameOrOptions === "string"
        ? { name: nameOrOptions }
        : nameOrOptions;

    appendSetCookie(
      getWritableHttpResponse(),
      stringifySetCookie({
        ...options,
        expires: new Date(0),
        name,
        path: options.path ?? "/",
        value: "",
      }),
    );

    return this;
  }

  toString(): string {
    return this.entries
      .map(({ name, value }) => stringifyCookie({ [name]: value }))
      .join("; ");
  }
}

/**
 * Returns serializable cookies parsed from the request header.
 * @param header - Raw Cookie header value.
 * @returns Serializable cookies parsed from the request header.
 */
function parseRequestCookies(header: string | undefined): RequestCookie[] {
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

/**
 * Returns whether the cookie can be safely serialized.
 * @param cookie - Cookie definition and its attributes.
 * @returns Whether the cookie can be safely serialized.
 */
function isSerializableCookie(cookie: RequestCookie): boolean {
  try {
    stringifyCookie({ [cookie.name]: cookie.value });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns response cookie with normalized expiration and default path.
 * @param cookie - Cookie definition and its attributes.
 * @returns Response cookie with normalized expiration and default path.
 */
function normalizeResponseCookie(cookie: ResponseCookie) {
  return {
    ...cookie,
    expires:
      typeof cookie.expires === "number"
        ? new Date(cookie.expires)
        : cookie.expires,
    path: cookie.path ?? "/",
  };
}

/**
 * Returns header value, joining multiple values when necessary.
 * @param headers - HTTP headers associated with the request or response.
 * @param name - Name used to identify the resource.
 * @returns Header value, joining multiple values when necessary.
 */
function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const entry = Object.entries(headers).find(
    ([headerName]) => headerName.toLowerCase() === name,
  );
  const value = entry?.[1];

  return Array.isArray(value) ? value.join("; ") : value;
}

/**
 * Appends a Set-Cookie value without discarding existing cookies.
 * @param response - HTTP response to inspect or update.
 * @param value - Value to inspect or transform.
 */
function appendSetCookie(
  response: WritableHttpResponseLike,
  value: string,
): void {
  if (supportsAppendHeader(response)) {
    response.appendHeader("Set-Cookie", value);
    return;
  }

  const current = response.getHeader("Set-Cookie");
  const values =
    current === undefined
      ? []
      : Array.isArray(current)
        ? current.map(String)
        : [String(current)];

  response.setHeader("Set-Cookie", [...values, value]);
}

/**
 * Returns whether the response exposes an appendHeader method.
 * @param response - HTTP response to inspect or update.
 * @returns Whether the response exposes an appendHeader method.
 */
function supportsAppendHeader(
  response: WritableHttpResponseLike,
): response is Extract<WritableHttpResponseLike, { appendHeader: unknown }> {
  return (
    "appendHeader" in response && typeof response.appendHeader === "function"
  );
}
