import { Injectable } from "@nestjs/common";
import type { GraphQLEnumValueConfigMap } from "graphql";

import type {
  GraphQLEnumOptions,
  GraphQLFeatureOptions,
} from "#engine/graphql/index.js";

import type { DynamicEnumType } from "./interfaces/dynamic-enum-type.interface.js";

/** Supplies enums collected during application initialization to the schema builder. */
@Injectable()
export class DynamicEnumRegistry implements GraphQLFeatureOptions {
  readonly enums: GraphQLEnumOptions[] = [];

  /**
   * Registers the members supplied by one application.
   * @param type - Shared reference returned by createDynamicEnumType.
   * @param values - GraphQL names mapped to member configuration.
   * @throws {Error} If the enum was registered more than once.
   */
  register(type: DynamicEnumType, values: GraphQLEnumValueConfigMap): void {
    if (this.enums.some((definition) => definition.name === type.name)) {
      throw new Error(`Duplicate dynamic enum registration: ${type.name}`);
    }
    this.enums.push({ type, ...type, values });
  }
}
