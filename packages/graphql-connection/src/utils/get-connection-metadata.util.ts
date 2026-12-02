import { GRAPHQL_CONNECTION_METADATA } from "../graphql-connection.constants.js";
import type { ConnectionMetadata } from "../interfaces/index.js";
import type { ConnectionClass } from "../types/index.js";

/**
 * Resolves the query metadata attached to a generated connection or subclass.
 * @template Entity - The entity type.
 * @param connection - The generated connection.
 * @returns The connection's entity, fields and filter schema.
 * @throws {Error} The class does not have connection metadata.
 */
export function getConnectionMetadata<Entity extends object>(
  connection: ConnectionClass<Entity>,
): ConnectionMetadata<Entity> {
  const metadata: ConnectionMetadata<Entity> | undefined = Reflect.getMetadata(
    GRAPHQL_CONNECTION_METADATA,
    connection,
  );
  if (!metadata) {
    throw new Error("Connection metadata not found");
  }
  return metadata;
}
