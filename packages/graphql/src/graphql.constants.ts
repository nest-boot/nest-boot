import type { GraphQLResolveInfo } from "graphql";

// The cost hook and resolver share one info object for this field invocation.
export const PREPARED_FIELD_ARGS = new WeakMap<
  GraphQLResolveInfo,
  Record<string, unknown>
>();

export const PREPARED_ARGS_EXTENSION = "nestBootPreparedArgs";

export const GRAPHQL_FEATURE = Symbol("GRAPHQL_FEATURE");

export const RESOLVER_TYPE_METADATA = "graphql:resolver_type";

export const RESOLVER_NAME_METADATA = "graphql:resolver_name";

export const RESOLVER_PROPERTY_METADATA = "graphql:resolve_property";

export const SCALAR_NAME_METADATA = "graphql:scalar_name";

export const SCALAR_TYPE_METADATA = "graphql:scalar_type";

export const PARAM_ARGS_METADATA = "__routeArguments__";

export const ARGS_TYPE_METADATA = "graphql:args_type";

export const SUBSCRIPTION_OPTIONS_METADATA = "graphql:subscription_options;";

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
