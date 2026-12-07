/**
 * Quotes a SQL identifier, escaping embedded double quotes.
 * @param identifier - Raw or MikroORM-mapped column identifier.
 * @returns Double-quoted SQL identifier.
 */
export function quoteSqlIdentifier(identifier: unknown): string {
  return `"${String(identifier).replaceAll('"', '""')}"`;
}
