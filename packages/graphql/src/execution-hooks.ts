import type { GraphQLResolveInfo, VariableValues } from "graphql";

import type { ExecutionHooks } from "./interfaces/execution-hooks.interface.js";
import type { OperationArguments } from "./operation-arguments.js";

// A finished operation or disconnected stream must not start new fields.
export const EXECUTIONS = new WeakMap<
  object,
  {
    hooks?: ExecutionHooks;
    fields?: OperationArguments;
    prepareEvent?: (variables: VariableValues) => Promise<void>;
    closed?: boolean;
    root?: GraphQLResolveInfo["path"];
    close?: () => Promise<unknown>;
  }
>();
