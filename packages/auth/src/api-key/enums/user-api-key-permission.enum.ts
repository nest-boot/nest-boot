import { createDynamicEnumType } from "@nest-boot/graphql";

export const UserApiKeyPermission = createDynamicEnumType({
  name: "UserApiKeyPermission",
  description:
    "Platform and workspace permissions that can be scoped onto a user-owned API key.",
});
