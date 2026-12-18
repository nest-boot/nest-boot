import type { GraphQLResolveInfo } from "graphql";

import type { ExecutionHooks } from "./interfaces/execution-hooks.interface.js";

// Each stream has its own context, even when no cost hooks are registered.
// A disconnect can race any asynchronous step of an event.
export const EXECUTIONS = new WeakMap<
  object,
  {
    hooks?: ExecutionHooks;
    cancelled?: boolean;
    root?: GraphQLResolveInfo["path"];
    close?: () => Promise<unknown>;
  }
>();
