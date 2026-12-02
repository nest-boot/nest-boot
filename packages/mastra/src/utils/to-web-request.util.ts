import type { Request } from "express";

/**
 * Converts an Express request into a Web Fetch `Request` for Mastra handlers.
 * @param req - Incoming Express request
 * @returns Web-standard Request with method and headers
 */
export function toWebRequest(req: Request): globalThis.Request {
  const hostHeader = req.get("host");
  const host = hostHeader && hostHeader.length > 0 ? hostHeader : "localhost";
  const url = `${req.protocol || "http"}://${host}${req.originalUrl || req.url}`;
  const headers = new Headers();

  for (const [key, value] of Object.entries(req.headers)) {
    if (!value) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const entry of value) {
        headers.append(key, entry);
      }
    } else {
      headers.set(key, value);
    }
  }

  return new globalThis.Request(url, {
    method: req.method,
    headers,
  });
}
