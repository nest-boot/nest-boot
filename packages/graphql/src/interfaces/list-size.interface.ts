/** Describes how a resolver sizes a list or lists on its result. */
export interface ListSize {
  /** Fallback size when the caller provides no slicing argument. */
  assumedSize?: number;
  /** Non-negative safe integer limits or array arguments whose lengths bound the list. */
  slicingArguments?: readonly string[];
  /** Required on object results. Name each materialized list by its GraphQL field name. */
  sizedFields?: readonly string[];
  /** Require exactly one slicing argument. Defaults to true. */
  requireOneSlicingArgument?: boolean;
}
