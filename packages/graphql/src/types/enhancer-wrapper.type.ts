import type { ProviderWrapper } from "./provider-wrapper.type.js";

export type EnhancerWrapper = ReturnType<
  ProviderWrapper["getEnhancersMetadata"]
>[number];
