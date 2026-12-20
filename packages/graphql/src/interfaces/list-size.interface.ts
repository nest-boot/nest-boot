/** Describes how a resolver sizes a list or lists on its result. */
export interface ListSize {
  /** Fallback size when the caller provides no slicing argument. */
  assumedSize?: number;
  /** Integer limits or array arguments whose lengths bound the list. */
  slicingArguments?: readonly string[];
  /** Lists materialized on the returned object, even when omitted by the client. */
  sizedFields?: readonly string[];
  /** Require exactly one slicing argument. Defaults to true. */
  requireOneSlicingArgument?: boolean;
}
