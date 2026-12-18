import { createDynamicEnumType } from "@nest-boot/graphql";

export const UserRole = createDynamicEnumType({
  name: "UserRole",
  description: "Platform-level roles assignable to user accounts.",
});
