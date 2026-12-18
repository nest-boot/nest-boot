import type { Abstract } from "@nestjs/common";
import { parse } from "graphql";

import { DirectiveParsingError } from "../schema-builder/errors/directive-parsing.error.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";

/**
 * Adds one or more directives to a field, type, or handler. Passing an array
 * attaches every directive in a single decorator call, equivalent to stacking
 * multiple `@Directive(...)` decorators.
 * @param sdl Directive in GraphQL syntax.
 * @returns Decorator recording the directive on its target.
 */
export function Directive(
  sdl: string | string[],
): MethodDecorator & PropertyDecorator & ClassDecorator {
  const sdls = Array.isArray(sdl) ? sdl : [sdl];
  sdls.forEach(validateDirective);

  return (target: Abstract<object> | object, key?: string | symbol) => {
    LazyMetadataStorage.store(key ? target.constructor : target, () => {
      if (key) {
        sdls.forEach((singleSdl) => {
          TypeMetadataStorage.addDirectivePropertyMetadata({
            target: target.constructor,
            fieldName: key as string,
            sdl: singleSdl,
          });
        });
      } else {
        // Class directives are prepended (see addDirectiveMetadata()), so
        // register the last one first to keep the array in source order.
        [...sdls].reverse().forEach((singleSdl) => {
          TypeMetadataStorage.addDirectiveMetadata({
            target: target as Abstract<object>,
            sdl: singleSdl,
          });
        });
      }
    });
  };
}

/**
 *
 * @param sdl Directive in GraphQL syntax.
 */
function validateDirective(sdl: string) {
  try {
    parse(`type String ${sdl}`);
  } catch {
    throw new DirectiveParsingError(sdl);
  }
}
