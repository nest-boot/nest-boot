import type { EnhancerWrapper } from "../types/enhancer-wrapper.type.js";

export interface EnhancerCacheEntry {
  moduleToken: string;
  classRef: unknown;
  enhancerInstanceWrapper?: EnhancerWrapper;
  targetNodeId?: string;
  enhancerRef?: unknown;
  methodKey?: string;
  subtype: "guard" | "interceptor" | "pipe" | "filter";
}
