import type { StepParams } from "@mastra/core/workflows";

import type { StepStaticKeys } from "./step-static-keys.type.js";

/** Runtime options passed exclusively to `super(options)` inside a `BaseStep` subclass. */
export type BaseStepOptions = Omit<
  StepParams<string, any, any, any, any, any, any>,
  StepStaticKeys | "execute"
>;
