import type { ConfigService } from "@nest-boot/config";

import { POSTGRES_PROTOCOLS } from "../mastra.constants.js";

/**
 * Resolves a PostgreSQL connection string from `MASTRA_DATABASE_URL ?? DATABASE_URL`
 * when its protocol is `postgres:` or `postgresql:`.
 * @param configService - Nest Boot ConfigService instance
 * @returns Trimmed PostgreSQL connection string, or `undefined` when absent or non-PostgreSQL
 */
export function resolvePostgresDatabaseUrl(
  configService: ConfigService,
): string | undefined {
  const trimmedMastraUrl = configService
    .get<string>("MASTRA_DATABASE_URL")
    ?.trim();
  const candidate =
    trimmedMastraUrl && trimmedMastraUrl.length > 0
      ? trimmedMastraUrl
      : configService.get<string>("DATABASE_URL")?.trim();
  if (!candidate) {
    return undefined;
  }

  try {
    const parsed = new URL(candidate);
    return POSTGRES_PROTOCOLS.has(parsed.protocol) ? candidate : undefined;
  } catch {
    return undefined;
  }
}
