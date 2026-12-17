/**
 * The API surface of this module has been heavily inspired by the "type-graphql" library (https://github.com/MichalLytek/type-graphql), originally designed & released by Michal Lytek.
 * To avoid numerous breaking changes, the public API is backward-compatible and may resemble "type-graphql".
 */

import { Type } from "@nestjs/common";
import { ResolveTypeFn } from "../interfaces/resolve-type-fn.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";

/**
 * Interface defining options that can be passed to `createUnionType` function.
 */
export interface UnionOptions<
  T extends readonly Type<unknown>[] = Type<unknown>[],
> {
  /**
   * Name of the union.
   */
  name?: string;
  /**
   * Description of the union.
   */
  description?: string;
  /**
   * Custom implementation of the "resolveType" function.
   */
  resolveType?: ResolveTypeFn<any, any>;
  /**
   * Types that the union consist of.
   */
  types: () => T;
  /**
   * An array of directive SDL strings (e.g. `['@tag(name: "internal")']`) to be
   * applied on the generated union type.
   */
  directives?: string[];
}

export type ArrayElement<ArrayType extends readonly unknown[]> =
  ArrayType[number];
export type Union<T extends readonly any[]> = InstanceType<ArrayElement<T>>;

/**
 * Creates a GraphQL union type composed of types references.
 * @param options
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

  LazyMetadataStorage.store(id, () =>
    TypeMetadataStorage.addUnionMetadata({
      id,
      name,
      description,
      typesFn: types,
      resolveType,

      directives,
    }),
  );
  return id as any;
}
