import type { GraphQLResolveInfo } from "graphql";

interface FieldExecution {
  /** Prepared inputs for the resolver, when available. */
  args?: Record<string, unknown>;
  /** Observe the result and the effective arguments before resolver-local changes. */
  complete(result: unknown, args: Record<string, unknown>): void;
}

/** Execution hooks for ordinary operations and subscription events. */
export interface ExecutionHooks {
  /** Called after filtering and before executing the event's root field. */
  onEvent?(info: GraphQLResolveInfo): Promise<void>;
  /** Supply a field's prepared arguments and completion callback, or skip it. */
  onField(info: GraphQLResolveInfo): FieldExecution | false;
  /** Finalize this event and return its result extensions. */
  onEventEnd?(failed: boolean): Promise<Record<string, unknown>>;
}
