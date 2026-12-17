import { createDynamicEnumType } from "@nest-boot/graphql";

export const SystemApiKeyPermission = createDynamicEnumType({
  name: "SystemApiKeyPermission",
  description:
    "Platform-level permissions that can be scoped onto a system-account API key.",
});
