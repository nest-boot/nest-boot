import type { KebabCaseIdentifier } from "@nest-boot/common";

/** Validates lowercase `resource:action` segments with single hyphens, but no underscores. */
export type PermissionName<Value extends string> =
  Value extends `${infer Resource}:${infer Action}`
    ? Resource extends KebabCaseIdentifier<Resource>
      ? Action extends KebabCaseIdentifier<Action>
        ? Value
        : never
      : never
    : never;
