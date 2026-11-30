import { POSTGRES_PROTOCOLS } from "../mastra.constants.js";

/**
 * Resolves a PostgreSQL connection string from `MASTRA_DATABASE_URL ?? DATABASE_URL`
 * when its protocol is `postgres:` or `postgresql:`.
 * @param mastraDatabaseUrl - Optional dedicated `MASTRA_DATABASE_URL` environment value
 * @param databaseUrl - Fallback `DATABASE_URL` environment value
 * @returns Trimmed PostgreSQL connection string, or `undefined` when absent or non-PostgreSQL
 */
export function resolvePostgresDatabaseUrl(
  mastraDatabaseUrl = process.env.MASTRA_DATABASE_URL,
  databaseUrl = process.env.DATABASE_URL,
): string | undefined {
  const trimmedMastraUrl = mastraDatabaseUrl?.trim();
  const candidate =
    trimmedMastraUrl && trimmedMastraUrl.length > 0
      ? trimmedMastraUrl
      : databaseUrl?.trim();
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
