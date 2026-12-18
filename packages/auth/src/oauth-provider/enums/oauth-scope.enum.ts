import { createDynamicEnumType } from "@nest-boot/graphql";

export const OAuthScope = createDynamicEnumType({
  name: "OAuthScope",
  description: "Scopes supported by the workspace OAuth provider.",
});
