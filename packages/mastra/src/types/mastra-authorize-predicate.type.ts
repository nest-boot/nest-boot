import type { RequestContext as MastraRequestContext } from "@mastra/core/request-context";
import type { AuthPredicateContext } from "@nest-boot/auth";

/** Predicate evaluated during Mastra agent discovery for a decorated tool, sub-agent, or workflow. */
export type MastraAuthorizePredicate<TInstance = unknown> = (
  context: AuthPredicateContext<TInstance>,
  options?: { requestContext?: MastraRequestContext },
) => boolean | Promise<boolean>;
