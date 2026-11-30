import type {
  Tool as MastraTool,
  ToolExecuteContext,
  ToolExecutionContext,
  ValidationError,
} from "@mastra/core/tools";

import type { BaseToolOptions } from "./base-tool-options.type.js";

/** Constructor type returned by the `BaseTool(definition)` class factory. */
export type BaseToolConstructor<
  TInput = unknown,
  TOutput = unknown,
  TSuspend = unknown,
  TResume = unknown,
  TRequestContext = unknown,
> = abstract new (
  options?: BaseToolOptions<
    TInput,
    TOutput,
    TSuspend,
    TResume,
    TRequestContext
  >,
) => Omit<
  MastraTool<
    TInput,
    TOutput,
    TSuspend,
    TResume,
    ToolExecutionContext<TSuspend, TResume, TRequestContext>,
    string,
    TRequestContext
  >,
  "execute"
> & {
  execute(
    inputData: TInput,
    context?: ToolExecuteContext<
      ToolExecutionContext<TSuspend, TResume, TRequestContext>,
      TRequestContext
    >,
  ): Promise<TOutput | ValidationError>;
};
