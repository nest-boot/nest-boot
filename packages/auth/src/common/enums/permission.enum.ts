import { createDynamicEnumType } from "@nest-boot/graphql";

export const Permission = createDynamicEnumType({
  name: "Permission",
  description:
    "Permission identifier. Each role, account and API key accepts only its own permission catalog.",
});
