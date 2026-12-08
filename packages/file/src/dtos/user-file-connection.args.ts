import { ArgsType, Field } from "@nest-boot/graphql";

import { ReferencedUserFileConnectionArgs } from "./referenced-user-file-connection.args.js";

@ArgsType()
export class UserFileConnectionArgs extends ReferencedUserFileConnectionArgs {
  @Field(() => Boolean, {
    nullable: true,
    description:
      "Optional filter by reference status: `true` returns only files referenced by a resource, `false` returns only unreferenced files, and omitting it returns both.",
  })
  used?: boolean;
}
