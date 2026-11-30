import type { ToolAction, ToolExecutionContext } from "@mastra/core/tools";

import type { ToolStaticKeys } from "./tool-static-keys.type.js";

/** Runtime options passed exclusively to `super(options)` inside a `BaseTool` subclass. */
export type BaseToolOptions<
  TInput = unknown,
  TOutput = unknown,
  TSuspend = unknown,
  TResume = unknown,
  TRequestContext = unknown,
> = Omit<
  ToolAction<
    TInput,
    TOutput,
    TSuspend,
    TResume,
    ToolExecutionContext<TSuspend, TResume, TRequestContext>,
    string,
    TRequestContext
  >,
  ToolStaticKeys | "execute" | "renderOnly"
>;
