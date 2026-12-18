import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { GraphQLInputType, isNonNullType } from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import type { GqlTypeReference } from "../../types/gql-type-reference.type.js";
import type { TypeOptions } from "../../types/type-options.type.js";
import { CannotDetermineInputTypeError } from "../errors/cannot-determine-input-type.error.js";
import { DefaultNullableConflictError } from "../errors/default-nullable-conflict.error.js";
import { TypeMapperService } from "../services/type-mapper.service.js";
import { TypeDefinitionsStorage } from "../storages/type-definitions.storage.js";

@Injectable()
export class InputTypeFactory {
  constructor(
    private readonly typeDefinitionsStorage: TypeDefinitionsStorage,
    private readonly typeMapperService: TypeMapperService,
  ) {}

  public create(
    hostType: string,
    typeRef: GqlTypeReference,
    buildOptions: BuildSchemaOptions,
    typeOptions: TypeOptions = {},
  ): GraphQLInputType {
    let inputType: GraphQLInputType | undefined =
      this.typeMapperService.mapToLeafType(
        typeRef,
        buildOptions.scalarsMap,
        buildOptions.dateScalarMode,
        buildOptions.numberScalarMode,
      );
    if (!inputType) {
      inputType = this.typeDefinitionsStorage.getInputTypeAndExtract(
        typeRef as any,
      );
      if (!inputType) {
        const isRegisteredAsObjectType =
          typeof typeRef === "function" &&
          !!this.typeDefinitionsStorage.getObjectTypeByTarget(
            typeRef as Abstract<object>,
          );
        throw new CannotDetermineInputTypeError(
          hostType,
          typeRef,
          isRegisteredAsObjectType,
        );
      }
    }
    const type = this.typeMapperService.mapToGqlType(
      hostType,
      inputType,
      typeOptions,
    );
    // graphql-js treats any default other than "undefined" as a default, so
    // "null" would make a non-nullable argument / input field optional (and
    // pass "null" to the resolver) while the schema still shows it as required.
    if (typeOptions.defaultValue === null && isNonNullType(type)) {
      throw new DefaultNullableConflictError(
        hostType,
        typeOptions.defaultValue,
        typeOptions.nullable ?? false,
      );
    }
    return type;
  }
}
