import type { AnyMastraStep } from "./any-mastra-step.type.js";

// Schema extraction must not constrain a subclass's stricter execute parameter.
export type MastraStepSchemas = Pick<
  AnyMastraStep,
  | "inputSchema"
  | "outputSchema"
  | "stateSchema"
  | "resumeSchema"
  | "suspendSchema"
  | "requestContextSchema"
>;
