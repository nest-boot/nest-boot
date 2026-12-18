import { Type } from "@nestjs/common";

import type { UnionOptions } from "../interfaces/union-options.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import type { Union } from "../types/union.type.js";

/**
 * Creates a GraphQL union type composed of types references.
 * @param options Configuration for this declaration.
 * @returns Type reference for the declared union.
 */
export function createUnionType<
  T extends readonly Type<unknown>[] = Type<unknown>[],
>(options: UnionOptions<T>): Union<T> {
  if (!options || typeof options.name !== "string" || options.name === "") {
    throw new Error(
      `createUnionType requires an "options" object with a non-empty "name" (e.g. createUnionType({ name: 'MyUnion', types: () => [TypeA, TypeB] })).`,
    );
  }
  if (typeof options.types !== "function") {
    throw new Error(
      `createUnionType requires "options.types" to be a function returning the union member classes (e.g. types: () => [TypeA, TypeB]).`,
    );
  }
  const { name, description, types, resolveType, directives } = options;
  const id = Symbol(name);

  LazyMetadataStorage.store(id, () => {
    TypeMetadataStorage.addUnionMetadata({
      id,
      name,
      description,
      typesFn: types,
      resolveType,

      directives,
    });
  });
  return id as any;
}
