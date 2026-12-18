import { createDynamicEnumType } from "@nest-boot/graphql";

export const WorkspaceRole = createDynamicEnumType({
  name: "WorkspaceRole",
  description:
    "Workspace-scoped roles assignable to workspace members and invitations.",
});
