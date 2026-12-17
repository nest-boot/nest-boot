import { createDynamicEnumType } from "@nest-boot/graphql";

export const WorkspaceApiKeyPermission = createDynamicEnumType({
  name: "WorkspaceApiKeyPermission",
  description:
    "Workspace permissions that can be scoped onto a workspace API key.",
});
