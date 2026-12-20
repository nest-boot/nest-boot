import { ReferenceKind, t } from "@mikro-orm/core";

import type { EntityPrimaryKey } from "../interfaces/entity-primary-key.interface.js";

/**
 * Builds a scalar key definition for this connection.
 * @param options - Storage type and synchronous string generator.
 * @returns Options suitable for MikroORM primary key registration.
 * @throws {TypeError} The storage type or generator is invalid.
 */
export function entityPrimaryKey(options: EntityPrimaryKey) {
  if (
    !options ||
    !["uuid", "bigint", "text"].includes(options.type) ||
    typeof options.generate !== "function"
  ) {
    throw new TypeError(
      "Expected a uuid, bigint or text primary key with a generate function",
    );
  }
  const { type, generate } = options;
  const next = () => {
    const id = generate();
    if (typeof id !== "string") {
      throw new TypeError("Primary key generators must return a string");
    }
    return id;
  };
  return {
    name: "id" as const,
    kind: ReferenceKind.SCALAR,
    primary: true,
    runtimeType: "string",
    type,
    ...(type === "bigint" ? { customType: new t.bigint("string") } : {}),
    autoincrement: false,
    onCreate: next,
  };
}
