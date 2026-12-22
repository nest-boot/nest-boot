import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { Permission } from "../../common/enums/permission.enum.js";

/** Replaces direct permissions assigned to a workspace member. */
@InputType({
  description:
    "Complete replacement list of explicit workspace permission overrides for a workspace member.",
})
export class WorkspaceMemberPermissionsSetInput {
  /** Complete replacement direct-permission list. */
  @ZodField((z) => z.array(z.string()))
  @Field(() => [Permission], {
    description:
      "Complete list of explicit workspace permissions to store on the member (an empty list removes all direct overrides).",
  })
  permissions!: string[];
}
