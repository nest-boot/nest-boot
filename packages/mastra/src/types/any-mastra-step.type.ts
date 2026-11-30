import type { DefaultEngineType, Step } from "@mastra/core/workflows";

export type AnyMastraStep = Step<
  string,
  any,
  any,
  any,
  any,
  any,
  DefaultEngineType,
  any
>;
