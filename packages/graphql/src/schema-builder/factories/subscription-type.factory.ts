import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { GraphQLObjectType } from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import { TypeMetadataStorage } from "../storages/type-metadata.storage.js";
import { RootTypeFactory } from "./root-type.factory.js";

@Injectable()
export class SubscriptionTypeFactory {
  constructor(private readonly rootTypeFactory: RootTypeFactory) {}

  public create(
    typeRefs: Abstract<object>[],
    options: BuildSchemaOptions,
  ): GraphQLObjectType | undefined {
    const objectTypeName = "Subscription";
    const subscriptionsMetadata =
      TypeMetadataStorage.getSubscriptionsMetadata();

    return this.rootTypeFactory.create(
      typeRefs,
      subscriptionsMetadata,
      objectTypeName,
      options,
    );
  }
}
