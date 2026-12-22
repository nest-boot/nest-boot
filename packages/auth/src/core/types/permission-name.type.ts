import type { KebabCaseIdentifier } from "@nest-boot/common";

/** Validates the optional namespace and both parts of [namespace.]resource:action. */
export type PermissionName<Value extends string> =
  Value extends `${infer Resource}:${infer Action}`
    ? Action extends KebabCaseIdentifier<Action>
      ? Resource extends `${infer Namespace}.${infer Name}`
        ? Namespace extends KebabCaseIdentifier<Namespace>
          ? Name extends KebabCaseIdentifier<Name>
            ? Value
            : never
          : never
        : Resource extends KebabCaseIdentifier<Resource>
          ? Value
          : never
      : never
    : never;
