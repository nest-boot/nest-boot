import type { ControllerWrapper } from "./controller-wrapper.type.js";

export type EnhancerWrapper = ReturnType<
  ControllerWrapper["getEnhancersMetadata"]
>[number];
