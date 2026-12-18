import { createDynamicEnumType } from "@nest-boot/graphql";

export const WorkspacePermission = createDynamicEnumType({
  name: "WorkspacePermission",
  description:
    "Workspace-scoped permissions that can be granted to workspace members via roles or explicit overrides.",
});
