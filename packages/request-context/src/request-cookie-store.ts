import { stringifyCookie, stringifySetCookie } from "cookie";

import type { CookieDeleteOptions } from "./interfaces/cookie-delete-options.interface.js";
import type { CookieOptions } from "./interfaces/cookie-options.interface.js";
import type { CookieStore } from "./interfaces/cookie-store.interface.js";
import type { RequestCookie } from "./interfaces/request-cookie.interface.js";
import type { ResponseCookie } from "./interfaces/response-cookie.interface.js";
import { appendSetCookie } from "./utils/append-set-cookie.util.js";
import { getWritableHttpResponse } from "./utils/get-writable-http-response.util.js";
import { normalizeResponseCookie } from "./utils/normalize-response-cookie.util.js";
import { parseRequestCookies } from "./utils/parse-request-cookies.util.js";

export class RequestCookieStore implements CookieStore {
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
