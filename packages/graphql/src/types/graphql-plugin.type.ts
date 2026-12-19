import type { Plugin } from "graphql-yoga";

import type { GraphQLContext } from "./graphql-context.type.js";

type ServerContext = Pick<GraphQLContext, "req" | "res">;

/** A Yoga plugin with access to the Nest HTTP request. */
export type GraphQLPlugin = Plugin<ServerContext, ServerContext>;
