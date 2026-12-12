import { User, Workspace } from "@nest-boot/auth";
import { getResourceOwnerType } from "@nest-boot/database";
import { TypeMetadataStorage } from "@nest-boot/graphql";
import {
  type ConnectionClass,
  getConnectionMetadata,
} from "@nest-boot/graphql-connection";
import { underscore } from "inflection";

import type { CustomViewScopeType } from "../types/custom-view-scope-type.type.js";

/**
 * Resolves the public resource, ownership and validation contract for a list.
 * @param connection - Registered connection class.
 * @returns The immutable registration used by schema and persistence.
 * @throws {Error} The scope or GraphQL resource name cannot be determined.
 */
export function describeViewResource(connection: ConnectionClass<object>) {
  const metadata = getConnectionMetadata(connection);
  const subject = metadata.entityClass;
  const owner = getResourceOwnerType(subject);
  let scope: CustomViewScopeType;
  if (owner === User) {
    scope = "user";
  } else if (owner === Workspace) {
    scope = "workspace";
  } else {
    throw new Error(
      `Cannot register ${connection.name}: ${subject.name} must be owned by User or Workspace`,
    );
  }
  const publicName =
    TypeMetadataStorage.getObjectTypeMetadataByTarget(connection)?.name;
  if (!publicName) {
    throw new Error(
      `Declare a GraphQL object type for custom view connection ${connection.name}`,
    );
  }
  const name = publicName.replace(/Connection$/, "");
  const key = underscore(name).toUpperCase();
  if (!/^[A-Z][A-Z0-9_]*$/.test(key)) {
    throw new Error(`Invalid custom view resource name: ${name}`);
  }
  return { connection, key, subject, scope, metadata };
}
