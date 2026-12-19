import type { GraphQLResolveInfo } from "graphql";

import type { ExecutionHooks } from "./interfaces/execution-hooks.interface.js";

// A finished operation or disconnected stream must not start new fields.
export const EXECUTIONS = new WeakMap<
  object,
  {
    hooks?: ExecutionHooks;
    closed?: boolean;
    root?: GraphQLResolveInfo["path"];
    close?: () => Promise<unknown>;
  }
>();
