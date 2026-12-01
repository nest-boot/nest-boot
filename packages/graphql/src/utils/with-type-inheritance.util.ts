import type { Type } from "@nestjs/common";
import * as nest from "@nestjs/graphql";
import type { ObjectTypeMetadata } from "@nestjs/graphql/dist/schema-builder/metadata/object-type.metadata.js";
import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";

import { typeRegistrations } from "../constants/type-registrations.constants.js";
import { inheritMixinFields } from "./inherit-mixin-fields.util.js";

type Kind = keyof typeof typeRegistrations;

const registrations = new WeakMap<
  ObjectTypeMetadata,
  {
    kind: Kind;
    interfaces: ObjectTypeMetadata["interfaces"];
    isOneOf: ObjectTypeMetadata["isOneOf"];
  }
>();
let installed = false;

/**
 * Extends a native decorator with field inheritance across undecorated mixins.
 * @param kind - GraphQL decorator and metadata registration to use.
 * @returns A factory forwarding the native decorator arguments.
 */
export function withTypeInheritance(
  kind: Kind,
): (...args: unknown[]) => ClassDecorator {
  return (...args) => {
    const decorate = Reflect.apply(nest[kind], undefined, args);
    return (target) => {
      decorate(target);
      if (Object.getPrototypeOf(target) === Function.prototype) {
        return;
      }

      // Input registrations are lazy. Tag the actual metadata entry so two
      // decorators on the same class retain independent inheritance chains.
      LazyMetadataStorage.store(() => {
        const entry: ObjectTypeMetadata | undefined = typeRegistrations[kind](
          target as unknown as Type,
        );
        if (entry) {
          registrations.set(entry, {
            kind,
            interfaces: entry.interfaces,
            isOneOf: entry.isOneOf,
          });
        }
      });

      if (installed) {
        return;
      }
      installed = true;
      const storage = nest.TypeMetadataStorage;
      const compile = storage.compileClassMetadata.bind(storage);
      // Nest has loaded native fields and CLI plugin metadata at this point.
      storage.compileClassMetadata = (items, options) => {
        compile(items, options);
        for (const item of items) {
          const declaration = registrations.get(item);
          if (declaration) {
            inheritMixinFields(item, declaration, compile);
          }
        }
      };
    };
  };
}
