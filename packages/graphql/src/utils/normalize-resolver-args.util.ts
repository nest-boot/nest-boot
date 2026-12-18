import { isType } from "graphql";

/**
 * @param args Arguments supplied to the resolver.
 * @returns Resolver arguments in standard GraphQL order.
 */
export function normalizeResolverArgs(args: any[]) {
  // resolveType receives (value, context, info, abstractType).
  if (isType(args[args.length - 1])) {
    return [args[0], undefined, args[1], args[2], args[3]];
  }
  return args;
}
