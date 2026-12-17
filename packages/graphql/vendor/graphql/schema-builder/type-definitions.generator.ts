import { Injectable } from "@nestjs/common";
import { GraphQLSchema } from "graphql";
import { BuildSchemaOptions, GraphQLEnumOptions } from "../interfaces/index.js";
import { EnumDefinitionFactory } from "./factories/enum-definition.factory.js";
import { InputTypeDefinitionFactory } from "./factories/input-type-definition.factory.js";
import { InterfaceDefinitionFactory } from "./factories/interface-definition.factory.js";
import { ObjectTypeDefinitionFactory } from "./factories/object-type-definition.factory.js";
import { UnionDefinitionFactory } from "./factories/union-definition.factory.js";
import { TypeDefinitionsStorage } from "./storages/type-definitions.storage.js";
import { TypeMetadataStorage } from "./storages/type-metadata.storage.js";

@Injectable()
export class TypeDefinitionsGenerator {
  constructor(
    private readonly typeDefinitionsStorage: TypeDefinitionsStorage,
    private readonly enumDefinitionFactory: EnumDefinitionFactory,
    private readonly inputTypeDefinitionFactory: InputTypeDefinitionFactory,
    private readonly objectTypeDefinitionFactory: ObjectTypeDefinitionFactory,
    private readonly interfaceDefinitionFactory: InterfaceDefinitionFactory,
    private readonly unionDefinitionFactory: UnionDefinitionFactory,
  ) {}

  generate(
    options: BuildSchemaOptions,
    enums: GraphQLEnumOptions[] = [],
    types: ReadonlySet<object | symbol> = new Set(),
  ) {
    const storage = this.typeDefinitionsStorage;
    storage.clear();
    storage.addEnums(
      enums.map((item) => this.enumDefinitionFactory.create(item)),
    );
    storage.addUnions(
      TypeMetadataStorage.getUnionsMetadata().map((item) =>
        this.unionDefinitionFactory.create(item),
      ),
    );
    storage.addInterfaces(
      TypeMetadataStorage.getInterfacesMetadata().map((item) =>
        this.interfaceDefinitionFactory.create(item, options),
      ),
    );
    storage.addObjectTypes(
      TypeMetadataStorage.getObjectTypesMetadata().map((item) =>
        this.objectTypeDefinitionFactory.create(item, options),
      ),
    );
    storage.addInputTypes(
      TypeMetadataStorage.getInputTypesMetadata().map((item) =>
        this.inputTypeDefinitionFactory.create(item, options),
      ),
    );
    return storage.getFeatureTypes(types);
  }

  /**
   * Records which of the generated object types are part of the schema built
   * from them, for the "resolveType" functions of its interfaces.
   */
  bindSchema(schema: GraphQLSchema) {
    this.typeDefinitionsStorage.getGeneratedObjectTypes().bindSchema(schema);
  }
}
