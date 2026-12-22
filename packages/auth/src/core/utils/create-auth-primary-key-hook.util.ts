import {
  type EntityCtor,
  type EntityMetadata,
  EntitySchema,
  ReferenceKind,
  t,
} from "@mikro-orm/core";

import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Maps legacy IDs only on the enabled Auth entities.
 * @param entities - Auth models enabled for this connection.
 * @param key - Storage type and synchronous string generator.
 * @returns The per-connection metadata hook.
 * @throws {TypeError} If the key strategy is invalid.
 */
export function createAuthPrimaryKeyHook(
  entities: readonly (EntityCtor<object> | EntitySchema)[],
  key: NonNullable<AuthModuleOptions["primaryKey"]>,
) {
  const { type, generate } = key;
  if (
    (type !== "uuid" && type !== "bigint") ||
    typeof generate !== "function"
  ) {
    throw new TypeError(
      "Expected a uuid or bigint Auth primary key with a generate function",
    );
  }
  const targets = new Set(
    entities.map((entity) => (EntitySchema.is(entity) ? entity.class : entity)),
  );
  const onCreate = () => {
    const id = generate();
    if (typeof id !== "string") {
      throw new TypeError("Auth primary key generators must return a string");
    }
    return id;
  };
  return (meta: EntityMetadata) => {
    if (targets.has(meta.class)) {
      meta.addProperty({
        name: "id",
        kind: ReferenceKind.SCALAR,
        primary: true,
        runtimeType: "string",
        type,
        ...(type === "bigint" ? { customType: new t.bigint("string") } : {}),
        autoincrement: false,
        onCreate,
      });
    }
  };
}
