import { PARAM_ARGS_METADATA } from "../graphql.constants.js";
import type { ParamsMetadata } from "../types/params-metadata.type.js";

/**
 * Reads the args a param decorator at `index` adds to. An overriding method
 * starts from the args of the method it overrides, so the entry inherited at
 * `index` is left out and replaced by the one of the override (as
 * `getParamArgsMetadata()` of `@nestjs/common` does).
 * @param target Class or prototype declaring the member.
 * @param key Property name.
 * @param index Parameter position.
 * @returns Effective parameter bindings including inherited ones.
 */
export function getParamArgsMetadata(
  target: object,
  key: string | symbol,
  index: number,
): ParamsMetadata {
  const args: ParamsMetadata =
    Reflect.getMetadata(PARAM_ARGS_METADATA, target.constructor, key) ?? {};
  const inherited: ParamsMetadata =
    Reflect.getMetadata(
      PARAM_ARGS_METADATA,
      Object.getPrototypeOf(target.constructor),
      key,
    ) ?? {};
  // "assignMetadata()" spreads shallowly, so an entry the override inherited
  // keeps the reference of the entry of the parent class
  return Object.fromEntries(
    Object.entries(args).filter(
      ([argKey, arg]) => arg.index !== index || arg !== inherited[argKey],
    ),
  );
}
