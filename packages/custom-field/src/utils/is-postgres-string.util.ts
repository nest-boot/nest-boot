/// <reference lib="es2024.string" />

/**
 * @param value - Text or a JSON key destined for PostgreSQL.
 * @returns Whether the string is valid Unicode without a null character.
 */
export function isPostgresString(value: string): boolean {
  return value.isWellFormed() && !value.includes("\0");
}
