import type { GraphQLResolveInfo } from "graphql";

/** Execution hooks for ordinary operations and subscription events. */
export interface ExecutionHooks {
  /** Called after filtering and before executing the event's root field. */
  onEvent?(info: GraphQLResolveInfo): Promise<void>;
  /** Observe a field during execution, including its prepared arguments. */
  onField(
    info: GraphQLResolveInfo,
    args: Record<string, unknown>,
  ): ((result: unknown) => void) | false;
  /** Finalize this event and return its result extensions. */
  onEventEnd?(failed: boolean): Promise<Record<string, unknown>>;
}
