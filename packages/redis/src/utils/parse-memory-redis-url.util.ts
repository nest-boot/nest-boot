import type { ParsedMemoryRedisUrl } from "../interfaces/parsed-memory-redis-url.interface.js";

/**
 * Parses a `memory://` Redis URL into an optional shared instance name and database index.
 * @param url - Parsed `URL` instance with `protocol === "memory:"`.
 * @returns Optional instance name and database index.
 * @throws {TypeError} When unsupported URL components or an invalid database index are present.
 */
export function parseMemoryRedisUrl(url: URL): ParsedMemoryRedisUrl {
  if (url.username !== "" || url.password !== "") {
    throw new TypeError("In-memory REDIS_URL does not support credentials.");
  }
  if (url.port !== "") {
    throw new TypeError("In-memory REDIS_URL does not support a port.");
  }
  if (url.search !== "" || url.hash !== "") {
    throw new TypeError(
      "In-memory REDIS_URL does not support query parameters or fragments.",
    );
  }

  const segments = url.pathname.split("/").filter((segment) => segment !== "");
  if (segments.length > 1) {
    throw new TypeError(`Invalid database index in REDIS_URL: ${url.pathname}`);
  }

  let db: number | undefined;
  if (segments.length === 1) {
    if (!/^\d+$/.test(segments[0])) {
      throw new TypeError(
        `Invalid database index in REDIS_URL: ${url.pathname}`,
      );
    }
    db = Number(segments[0]);
  }

  const name =
    url.hostname !== "" ? decodeURIComponent(url.hostname) : undefined;
  return {
    ...(name !== undefined ? { name } : {}),
    ...(db !== undefined ? { db } : {}),
  };
}
