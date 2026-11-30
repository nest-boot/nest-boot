import type {
  DefaultEngineType,
  ExecuteFunctionParams,
} from "@mastra/core/workflows";

import type { MastraStepSchemas } from "./mastra-step-schemas.type.js";
import type { StepInput } from "./step-input.type.js";
import type { StepOutput } from "./step-output.type.js";
import type { StepRequestContext } from "./step-request-context.type.js";
import type { StepResume } from "./step-resume.type.js";
import type { StepState } from "./step-state.type.js";
import type { StepSuspend } from "./step-suspend.type.js";

/** Typed `execute` parameter object derived from a `BaseStep` subclass or Mastra `Step`. */
export type StepExecuteParams<T extends MastraStepSchemas> =
  ExecuteFunctionParams<
    StepState<T>,
    StepInput<T>,
    StepOutput<T>,
    StepResume<T>,
    StepSuspend<T>,
    DefaultEngineType,
    StepRequestContext<T>
  >;
