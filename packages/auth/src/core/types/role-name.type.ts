import type { KebabCaseIdentifier } from "@nest-boot/common";

/** Validates a lowercase role literal with single hyphens, but no underscores. */
export type RoleName<Value extends string> = Value extends
  | "true"
  | "false"
  | "null"
  ? never
  : KebabCaseIdentifier<Value>;
