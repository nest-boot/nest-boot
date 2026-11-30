import type {
  DefaultEngineType,
  ExecuteFunctionParams,
  InnerOutput,
  Step,
} from "@mastra/core/workflows";

import type { BaseStepOptions } from "./base-step-options.type.js";

/** Constructor type returned by the `BaseStep(schemas)` class factory. */
export type BaseStepConstructor<
  TInput,
  TOutput,
  TState = unknown,
  TResume = unknown,
  TSuspend = unknown,
  TRequestContext = unknown,
> = abstract new (options?: BaseStepOptions) => Omit<
  Step<
    string,
    TState,
    TInput,
    TOutput,
    TResume,
    TSuspend,
    DefaultEngineType,
    TRequestContext
  >,
  "execute"
> & {
  execute(
    params: ExecuteFunctionParams<
      TState,
      TInput,
      TOutput,
      TResume,
      TSuspend,
      DefaultEngineType,
      TRequestContext
    >,
  ): Promise<TOutput | InnerOutput>;
};
