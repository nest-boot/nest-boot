/**
 * Symbol used as a metadata key for storing connection metadata on connection classes.
 *
 * This symbol is used internally by the connection builder to attach metadata
 * (entity class, field options, filter schema) to generated connection classes.
 * The metadata is then used by the ConnectionQueryBuilder to construct queries.
 * @internal
 */
export const GRAPHQL_CONNECTION_METADATA = Symbol(
  "GRAPHQL_CONNECTION_METADATA",
);

/** Maximum requested page size for a Connection. */
export const MAX_CONNECTION_PAGE_SIZE = 100;

/** MikroORM options forwarded by connection page queries. */
export const CONNECTION_FIND_OPTION_KEYS = [
  "refresh",
  "disableIdentityMap",
  "lockMode",
] as const;

/** Scalar extension identifying the schema and fields used to parse a search expression. */
export const FILTER_METADATA_EXTENSION = "nestBootFilterMetadata";

/** Marks the filter of a bulk mutation that opts into saved view expansion. */
export const BULK_ARGS_EXTENSION = "nestBootBulkArgs";

/** Argument extension identifying the shared connection definition. */
export const CONNECTION_DEFINITION_EXTENSION = "nestBootConnectionDefinition";

/** Public inputs before scalar coercion replaces paths and normalizes values. */
export const CONNECTION_FILTER_INPUTS = new WeakMap<object, unknown>();
