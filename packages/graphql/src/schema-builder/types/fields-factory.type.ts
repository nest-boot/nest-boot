import { GraphQLFieldConfigMap } from "graphql";

import type { BuildSchemaOptions } from "../../interfaces/build-schema-options.interface.js";
import type { ResolverTypeMetadata } from "../interfaces/resolver-type-metadata.interface.js";

export type FieldsFactory<T = any, U = any> = (
  handlers: ResolverTypeMetadata[],
  options: BuildSchemaOptions,
) => GraphQLFieldConfigMap<T, U>;
