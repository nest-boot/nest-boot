import { SetMetadata } from "@nestjs/common";
import { ENTRY_PROVIDER_WATERMARK } from "@nestjs/common/constants.js";

import { Resolver } from "../enums/resolver.enum.js";
import {
  RESOLVER_NAME_METADATA,
  RESOLVER_TYPE_METADATA,
} from "../graphql.constants.js";

/**
 *
 * @param resolver Resolver declaration.
 * @param name Name exposed in the schema.
 * @param target Class or prototype declaring the member.
 * @param key Property name.
 * @param descriptor Descriptor of the decorated member.
 */
export function addResolverMetadata(
  resolver: Resolver | string | undefined,
  name: string | undefined,
  target: object,
  key?: string | symbol,
  descriptor?: any,
) {
  const owner = descriptor?.value ?? target;
  Reflect.defineMetadata(RESOLVER_TYPE_METADATA, resolver ?? name, owner);
  Reflect.defineMetadata(RESOLVER_NAME_METADATA, name, owner);
  if (key && typeof target === "object") {
    // A class that declares handlers (e.g., "@Injectable()" with "@Query()"
    // methods, without "@Resolver()") is an entry provider too: Nest binds
    // request or transient-scoped global enhancers to entry providers only
    SetMetadata(ENTRY_PROVIDER_WATERMARK, true)(target.constructor);
  }
}
