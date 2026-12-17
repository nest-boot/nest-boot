import { createDynamicEnumType } from "@nest-boot/graphql";

export const SystemAccountPermission = createDynamicEnumType({
  name: "SystemAccountPermission",
  description:
    "Platform-level permissions that can be granted to non-interactive system accounts.",
});
