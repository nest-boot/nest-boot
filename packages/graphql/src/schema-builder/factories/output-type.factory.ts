import { Injectable } from "@nestjs/common";
import { GraphQLOutputType } from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import type { GqlTypeReference } from "../../types/gql-type-reference.type.js";
import type { TypeOptions } from "../../types/type-options.type.js";
import { CannotDetermineOutputTypeError } from "../errors/cannot-determine-output-type.error.js";
import { TypeMapperService } from "../services/type-mapper.service.js";
import { TypeDefinitionsStorage } from "../storages/type-definitions.storage.js";

@Injectable()
export class OutputTypeFactory {
  constructor(
    private readonly typeDefinitionsStorage: TypeDefinitionsStorage,
    private readonly typeMapperService: TypeMapperService,
  ) {}

  public create(
    hostType: string,
    typeRef: GqlTypeReference,
    buildOptions: BuildSchemaOptions,
    typeOptions: TypeOptions = {},
  ): GraphQLOutputType {
    let gqlType: GraphQLOutputType | undefined =
      this.typeMapperService.mapToLeafType(
        typeRef,
        buildOptions.scalarsMap,
        buildOptions.dateScalarMode,
        buildOptions.numberScalarMode,
      );
    if (!gqlType) {
      gqlType = this.typeDefinitionsStorage.getOutputTypeAndExtract(typeRef);
      if (!gqlType) {
        throw new CannotDetermineOutputTypeError(hostType);
      }
    }
    return this.typeMapperService.mapToGqlType(hostType, gqlType, typeOptions);
  }
}
