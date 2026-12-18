import type { Abstract } from "@nestjs/common";
export interface ExtensionsMetadata {
  target: Abstract<object>;
  value: Record<string, unknown>;
}
