import type { Abstract } from "@nestjs/common";
export interface ResolverMetadata {
  name: string;
  type: string;
  methodName: string;
  callback?: Abstract<object> | Record<string, any>;
}
