import type { ConfigService } from "@nest-boot/config";

import { HTTP_PROTOCOLS } from "../mastra.constants.js";

/**
 * Parses `MASTRA_CLICKHOUSE_URL` into connection options for `ObservabilityStorageClickhouseVNext`.
 * Supports `http:`, `https:`, `clickhouse:`, and `clickhouses:` URLs with optional credentials,
 * database pathname, and query parameters.
 * @param configService - Nest Boot ConfigService instance
 * @returns Normalized ClickHouse URL and credentials, or `undefined` when absent or invalid
 */
export function resolveClickhouseConfig(
  configService: ConfigService,
): { url: string; username: string; password: string } | undefined {
  const trimmed = configService.get<string>("MASTRA_CLICKHOUSE_URL")?.trim();
  if (!trimmed) {
    return undefined;
  }

  try {
    const normalizedInput = trimmed
      .replace(/^clickhouse:\/\//i, "http://")
      .replace(/^clickhouses:\/\//i, "https://");
    const parsed = new URL(normalizedInput);
    if (!HTTP_PROTOCOLS.has(parsed.protocol)) {
      return undefined;
    }

    const username = parsed.username
      ? decodeURIComponent(parsed.username)
      : "default";
    const password = parsed.password ? decodeURIComponent(parsed.password) : "";

    parsed.username = "";
    parsed.password = "";

    return {
      url: parsed.toString(),
      username,
      password,
    };
  } catch {
    return undefined;
  }
}
