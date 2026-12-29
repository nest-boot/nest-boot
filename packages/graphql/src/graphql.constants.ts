import { GqlParamtype } from "./enums/gql-paramtype.enum.js";
import { Resolver } from "./enums/resolver.enum.js";

/** Numeric parameter keys consumed by Nest's ExternalContextCreator. */
export const GQL_PARAM_INDEX = {
  [GqlParamtype.ROOT]: 0,
  [GqlParamtype.CONTEXT]: 1,
  [GqlParamtype.INFO]: 2,
  [GqlParamtype.ARGS]: 3,
} as const satisfies Record<GqlParamtype, number>;

/** Root object names used in GraphQL resolver metadata. */
export const ROOT_TYPE_NAMES = {
  [Resolver.QUERY]: "Query",
  [Resolver.MUTATION]: "Mutation",
  [Resolver.SUBSCRIPTION]: "Subscription",
} as const satisfies Record<Resolver, string>;

export const PREPARED_ARGS_EXTENSION = "nestBootPreparedArgs";

export const DYNAMIC_ENUM_TYPE_METADATA = Symbol("graphql:dynamicEnumType");

export const ENUM_TYPE_METADATA = Symbol("graphql:enumType");

export const GRAPHQL_FEATURE = Symbol("GRAPHQL_FEATURE");

export const RESOLVER_TYPE_METADATA = "graphql:resolver_type";

export const RESOLVER_NAME_METADATA = "graphql:resolver_name";

export const RESOLVER_PROPERTY_METADATA = "graphql:resolve_property";

export const SCALAR_NAME_METADATA = "graphql:scalar_name";

export const SCALAR_TYPE_METADATA = "graphql:scalar_type";

export const PARAM_ARGS_METADATA = "__routeArguments__";

export const ARGS_TYPE_METADATA = "graphql:args_type";

export const SUBSCRIPTION_OPTIONS_METADATA = "graphql:subscription_options;";

export const OBJECT_TYPE_DECLARATION = "graphql:objectDeclaration";

export const CLASS_TYPE_METADATA = "graphql:class_type";

export const HIDE_FIELD_METADATA = "graphql:hide_field";

export const GRAPHQL_MODULE_OPTIONS = Symbol("GRAPHQL_MODULE_OPTIONS");

export const PLUGIN_METADATA = "graphql:plugin";

export const SUBSCRIPTION_TYPE = "Subscription";

export const GRAPHQL_SDL_FILE_HEADER = `\
# ------------------------------------------------------
# THIS FILE WAS AUTOMATICALLY GENERATED (DO NOT MODIFY)
# ------------------------------------------------------

`;

/** Optional scalar hook called with the original input object and its isolated copy. */
export const SCALAR_INPUT_CLONE_EXTENSION = "nestBootScalarInputClone";
