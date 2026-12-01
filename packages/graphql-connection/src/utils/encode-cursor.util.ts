/**
 * Encodes the ordered values from a database row.
 * @param position - Fields used to resume pagination.
 * @param position.id - Unique row ID.
 * @param position.value - Primary sort value when sorting by another field.
 * @returns An opaque cursor.
 */
export function encodeCursor(position: {
  id: string;
  value?: unknown;
}): string {
  const { id, value } = position;
  return Buffer.from(JSON.stringify({ id, value })).toString("base64");
}
