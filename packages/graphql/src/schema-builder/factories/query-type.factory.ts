import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { GraphQLObjectType } from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import { TypeDefinitionsStorage } from "../storages/type-definitions.storage.js";
import { TypeMetadataStorage } from "../storages/type-metadata.storage.js";
import { RootTypeFactory } from "./root-type.factory.js";

@Injectable()
export class QueryTypeFactory {
  constructor(
    private readonly rootTypeFactory: RootTypeFactory,
    private readonly typeDefinitionsStorage: TypeDefinitionsStorage,
  ) {}

  public create(
    typeRefs: Abstract<object>[],
    options: BuildSchemaOptions,
  ): GraphQLObjectType | undefined {
    const objectTypeName = "Query";
    const queriesMetadata = TypeMetadataStorage.getQueriesMetadata();

    const queryType = this.rootTypeFactory.create(
      typeRefs,
      queriesMetadata,
      objectTypeName,
      options,
    );
    if (queryType) {
      // Lets object types reference the root type, `@Field(() => 'Query')`,
      // e.g. to expose "query: Query!" on mutation payloads.
      this.typeDefinitionsStorage.addRootType(queryType);
    }
    return queryType;
  }
}
