import { createDynamicEnumType } from "@nest-boot/graphql";

export const [CustomFieldOwnerType, setCustomFieldOwnerTypeMembers] =
  createDynamicEnumType({
    name: "CustomFieldOwnerType",
    description:
      "Domain resource types in this application that support workspace custom field definitions.",
  });
