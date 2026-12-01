import type { Type } from "@nestjs/common";
import type { BuildSchemaOptions, PropertyMetadata } from "@nestjs/graphql";
import { ArgsFactory } from "@nestjs/graphql/dist/schema-builder/factories/args.factory.js";
import type { ObjectTypeMetadata } from "@nestjs/graphql/dist/schema-builder/metadata/object-type.metadata.js";
import { TypeMetadataStorage as storage } from "@nestjs/graphql/dist/schema-builder/storages/type-metadata.storage.js";
import { TypeDefinitionsGenerator } from "@nestjs/graphql/dist/schema-builder/type-definitions.generator.js";

import {
  compileDeclarations,
  typeRegistrations,
} from "../constants/type-registrations.constants.js";
import { copyInputField } from "./copy-input-field.util.js";
import { inheritMixinArgs } from "./inherit-mixin-args.util.js";
import { inheritMixinFields } from "./inherit-mixin-fields.util.js";

type Kind = keyof typeof typeRegistrations;
type SchemaOptions = BuildSchemaOptions & { includeModules?: Type[] };

const definitionKinds = {
  inputTypeDefinitionFactory: "InputType",
  objectTypeDefinitionFactory: "ObjectType",
  interfaceDefinitionFactory: "InterfaceType",
} as const;

type Factories = Record<
  keyof typeof definitionKinds,
  {
    create: (entry: ObjectTypeMetadata, options: BuildSchemaOptions) => unknown;
  }
>;
let installed = false;

/** Installs schema-local field inheritance while preserving Nest's decorator identities. */
export function installMixinInheritance(): void {
  if (installed) {
    return;
  }
  installed = true;

  // Supply each factory with a view of its metadata for this build only.
  // The native generator owns module selection and the resulting definitions.
  const generator = TypeDefinitionsGenerator.prototype as unknown as {
    generate: (
      this: Factories,
      options: BuildSchemaOptions,
      modules?: Type[],
    ) => void;
  };
  const generate = generator.generate;
  generator.generate = function (options, modules) {
    const visible = modules?.length
      ? new Set([
          ...storage.getObjectTypesMetadataByModules(modules),
          ...storage.getInterfacesMetadataByModules(modules),
          ...storage.getInputTypesMetadataByModules(modules),
        ])
      : undefined;
    const scoped = Object.create(this) as Factories;
    for (const key of Object.keys(definitionKinds) as (keyof Factories)[]) {
      const factory = this[key];
      const kind = definitionKinds[key];
      scoped[key] = {
        create(entry, buildOptions) {
          const view = inheritMixinFields(entry, kind, visible);
          return factory.create(
            kind === "InputType"
              ? { ...view, properties: view.properties?.map(copyInputField) }
              : view,
            buildOptions,
          );
        },
      };
    }
    generate.call(scoped, options, modules);
  };

  // Nest flattens an args chain for each resolver argument. Add mixin fields
  // only for ancestors on this side of an incompatible type boundary.
  const argsFactory = ArgsFactory.prototype as unknown as {
    createInheritedArgs: (
      chain: ObjectTypeMetadata[],
      options: SchemaOptions,
    ) => unknown;
  };
  const createArgs = argsFactory.createInheritedArgs;
  argsFactory.createInheritedArgs = function (chain, options) {
    const visible = options.includeModules?.length
      ? new Set(storage.getArgumentsMetadataByModules(options.includeModules))
      : undefined;
    const entries = inheritMixinArgs(chain)
      .filter((entry) => !visible || visible.has(entry))
      .map((entry) => ({
        ...entry,
        properties: entry.properties?.map(copyInputField),
      }));
    return createArgs.call(this, entries, options);
  };

  // The native resolver compiler consults declarations, before it applies
  // handler overrides. Supply the nearest mixin declaration at that lookup.
  const resolverStorage = storage as unknown as {
    findDeclaredField(
      target: Type,
      name: string,
      visited?: Set<Type>,
    ): PropertyMetadata | undefined;
  };
  const find = resolverStorage.findDeclaredField.bind(storage);
  resolverStorage.findDeclaredField = function (target, name, visited) {
    const native = find(target, name, visited);
    // A field supplied by an implemented interface has native precedence.
    if (
      native &&
      native.target !== target &&
      !(target.prototype instanceof native.target)
    ) {
      return native;
    }
    for (
      let type = target;
      type?.prototype;
      type = Object.getPrototypeOf(type) as Type
    ) {
      if (type === native?.target) {
        return native;
      }
      if (
        typeRegistrations.ObjectType(type) ||
        typeRegistrations.InterfaceType(type)
      ) {
        continue;
      }
      if (Object.values(typeRegistrations).some((lookup) => lookup(type))) {
        break;
      }
      const own: ObjectTypeMetadata = { target: type, name: type.name };
      compileDeclarations([own]);
      const mixinField = own.properties?.find(
        (property) => property.schemaName === name,
      );
      if (mixinField) {
        return mixinField;
      }
    }
    return native;
  };

  // Mapped-type helpers call compileClassMetadata directly. The schema
  // compiler also calls it, but its fields must stay native until module
  // filtering and resolver compilation finish.
  let compilingSchema = false;
  const compile = storage.compile.bind(storage);
  storage.compile = function (...args) {
    const previous = compilingSchema;
    compilingSchema = true;
    try {
      compile(...args);
    } finally {
      compilingSchema = previous;
    }
  };
  storage.compileClassMetadata = function (items, options) {
    compileDeclarations(items, options);
    if (compilingSchema) {
      return;
    }
    const leaf = items.at(-1);
    if (!leaf) {
      return;
    }
    const type = leaf.target as Type;
    const kind = (Object.keys(typeRegistrations) as Kind[]).find(
      (candidate) => typeRegistrations[candidate](type) === leaf,
    );
    if (!kind) {
      return;
    }

    // The helper merges this local array. Leave the original registrations
    // alone so selecting fields for one mapped type cannot affect another.
    const views =
      kind === "ArgsType"
        ? inheritMixinArgs(items)
        : items.map((item) => {
            const category =
              kind === "ObjectType" &&
              typeRegistrations.InterfaceType(item.target as Type) === item
                ? "InterfaceType"
                : kind;
            return inheritMixinFields(item, category);
          });
    items.splice(0, items.length, ...views);
  };
}
