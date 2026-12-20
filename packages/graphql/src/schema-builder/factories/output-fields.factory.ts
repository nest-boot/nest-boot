import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import type { GraphQLFieldConfigMap } from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import { InterfaceNotRegisteredError } from "../errors/interface-not-registered.error.js";
import type { InterfaceMetadata } from "../interfaces/interface-metadata.interface.js";
import type { ObjectTypeMetadata } from "../interfaces/object-type-metadata.interface.js";
import { TypeDefinitionsStorage } from "../storages/type-definitions.storage.js";
import { TypeMetadataStorage } from "../storages/type-metadata.storage.js";
import { TypeFieldsAccessor } from "../type-fields.accessor.js";
import { getFieldExtensions } from "../utils/get-field-extensions.util.js";
import { getInterfacesArray } from "../utils/get-interfaces-array.util.js";
import { ArgsFactory } from "./args.factory.js";
import { AstDefinitionNodeFactory } from "./ast-definition-node.factory.js";
import { OutputTypeFactory } from "./output-type.factory.js";

type Metadata = ObjectTypeMetadata | InterfaceMetadata;

@Injectable()
export class OutputFieldsFactory {
  constructor(
    private readonly typeDefinitionsStorage: TypeDefinitionsStorage,
    private readonly outputTypeFactory: OutputTypeFactory,
    private readonly typeFieldsAccessor: TypeFieldsAccessor,
    private readonly argsFactory: ArgsFactory,
    private readonly astDefinitionNodeFactory: AstDefinitionNodeFactory,
  ) {}

  // Object and interface types share the same inheritance rules. Look up
  // parents lazily so declaration order does not affect the schema.
  create(metadata: Metadata, options: BuildSchemaOptions) {
    const parent = Object.getPrototypeOf(metadata.target);
    return {
      interfaces: () => {
        const declared = getInterfacesArray(metadata.interfaces).map(
          (target) => {
            const definition =
              this.typeDefinitionsStorage.getInterfaceByTarget(target);
            if (!definition) {
              throw new InterfaceNotRegisteredError(metadata.name, target);
            }
            return definition.type;
          },
        );
        const inherited = this.getType(parent)?.getInterfaces();
        return inherited ? [...new Set([...declared, ...inherited])] : declared;
      },
      fields: () => {
        const base = this.getType(parent);
        const fields: GraphQLFieldConfigMap<
          Record<string, unknown>,
          unknown
        > = {
          ...base?.toConfig().fields,
        };
        const inherited = metadata.interfaces
          ? this.typeFieldsAccessor.getInterfaceProperties(
              metadata,
              base,
              (target) => !!this.getType(target),
            )
          : [];
        for (const property of [...inherited, ...(metadata.properties ?? [])]) {
          const field = TypeMetadataStorage.withBoundFieldResolver(
            metadata,
            property,
          );
          const type = this.outputTypeFactory.create(
            field.name,
            field.typeFn(),
            options,
            field.options,
          );
          const args = this.argsFactory.create(field.methodArgs ?? [], options);
          fields[field.schemaName] = {
            type,
            args,
            resolve: this.typeFieldsAccessor.createFieldResolver(field, type),
            description: field.description,
            deprecationReason: field.deprecationReason,
            astNode: this.astDefinitionNodeFactory.createFieldNode(
              field.name,
              type,
              field.directives,
            ),
            extensions: getFieldExtensions(type, field, args),
          };
        }
        return fields;
      },
    };
  }

  private getType(target: Abstract<object>) {
    return (
      this.typeDefinitionsStorage.getObjectTypeByTarget(target) ??
      this.typeDefinitionsStorage.getInterfaceByTarget(target)
    )?.type;
  }
}
