import { createDynamicEnumType } from "@nest-boot/graphql";

const description = "Registered list resources for saved views.";

export const [CustomViewResourceType, setCustomViewResourceTypeMembers] =
  createDynamicEnumType({ name: "CustomViewResourceType", description });

export const [
  UserCustomViewResourceType,
  setUserCustomViewResourceTypeMembers,
] = createDynamicEnumType({ name: "UserCustomViewResourceType", description });

export const [
  WorkspaceCustomViewResourceType,
  setWorkspaceCustomViewResourceTypeMembers,
] = createDynamicEnumType({
  name: "WorkspaceCustomViewResourceType",
  description,
});
