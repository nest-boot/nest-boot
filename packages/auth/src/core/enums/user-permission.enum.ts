import { createDynamicEnumType } from "@nest-boot/graphql";

export const UserPermission = createDynamicEnumType({
  name: "UserPermission",
  description:
    "Platform-wide permissions that can be granted to user accounts via roles or explicit overrides.",
});
