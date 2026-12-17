import { createDynamicEnumType } from "@nest-boot/graphql";

const description = "Registered list resources for saved views.";

export const CustomViewResourceType = createDynamicEnumType({
  name: "CustomViewResourceType",
  description,
});

export const UserCustomViewResourceType = createDynamicEnumType({
  name: "UserCustomViewResourceType",
  description,
});

export const WorkspaceCustomViewResourceType = createDynamicEnumType({
  name: "WorkspaceCustomViewResourceType",
  description,
});
