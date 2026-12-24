import type { RedisOptions } from "ioredis";

/**
 * Parses a Redis URL into connection options without reading the environment or opening a connection.
 * @param connectionUrl - A `redis://` or `rediss://` connection URL, including optional credentials, port and database.
 * @returns Options shared by Redis clients, queues and rate limiters.
 * @throws {TypeError} When the URL is invalid or uses an unsupported protocol such as `memory:`.
 */
export function parseRedisUrl(connectionUrl: string): RedisOptions {
  const url = new URL(connectionUrl);
  if (url.protocol === "memory:") {
    throw new TypeError(
      'parseRedisUrl does not support "memory:" URLs synchronously; use resolveRedisUrl() or createMemoryRedisConnection() instead.',
    );
  }
  if (url.protocol !== "redis:" && url.protocol !== "rediss:") {
    throw new TypeError(`Unsupported REDIS_URL protocol: ${url.protocol}`);
  }

  const port = url.port;
  const database = url.pathname.split("/")[1];
  const host = url.hostname;

  return {
    host: host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host,
    port: port ? +port : undefined,
    db: database ? +database : undefined,
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ...(url.protocol === "rediss:" ? { tls: {} } : {}),
  };
}
