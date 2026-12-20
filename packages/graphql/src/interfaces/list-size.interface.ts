/** Describes how a resolver sizes a list or lists on its result. */
export interface ListSize {
  /** Fallback size when the caller provides no slicing argument. */
  assumedSize?: number;
  /** Integer limits or array arguments whose lengths bound the list. */
  slicingArguments?: readonly string[];
  /** GraphQL names of lists materialized on the result. Each list has a single sizing declaration. */
  sizedFields?: readonly string[];
  /** Require exactly one slicing argument. Defaults to true. */
  requireOneSlicingArgument?: boolean;
}
