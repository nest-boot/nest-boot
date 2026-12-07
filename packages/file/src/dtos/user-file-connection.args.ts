import { ArgsType, Field } from "@nest-boot/graphql";

import { ReferencedUserFileConnectionArgs } from "./referenced-user-file-connection.args.js";

@ArgsType()
export class UserFileConnectionArgs extends ReferencedUserFileConnectionArgs {
  @Field(() => Boolean, { nullable: true })
  used?: boolean;
}
