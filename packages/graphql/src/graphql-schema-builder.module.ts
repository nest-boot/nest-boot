import { Module } from "@nestjs/common";
import { InitializeOnPreviewAllowlist } from "@nestjs/core/inspector/index.js";

import { GraphQLSchemaFactory } from "./schema-builder/graphql-schema.factory.js";
import { schemaBuilderFactories } from "./schema-builder/schema-builder.factories.js";
import { TypeMapperService } from "./schema-builder/services/type-mapper.service.js";
import { TypeDefinitionsStorage } from "./schema-builder/storages/type-definitions.storage.js";
import { TypeDefinitionsGenerator } from "./schema-builder/type-definitions.generator.js";
import { TypeFieldsAccessor } from "./schema-builder/type-fields.accessor.js";

@Module({
  providers: [
    ...schemaBuilderFactories,
    GraphQLSchemaFactory,
    TypeDefinitionsGenerator,
    TypeDefinitionsStorage,
    TypeMapperService,
    TypeFieldsAccessor,
  ],
  exports: [GraphQLSchemaFactory],
})
export class GraphQLSchemaBuilderModule {}

InitializeOnPreviewAllowlist.add(GraphQLSchemaBuilderModule);
