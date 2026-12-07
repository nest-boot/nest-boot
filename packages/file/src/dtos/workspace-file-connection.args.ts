import { ArgsType, Field } from "@nest-boot/graphql";

import { ReferencedWorkspaceFileConnectionArgs } from "./referenced-workspace-file-connection.args.js";

@ArgsType()
export class WorkspaceFileConnectionArgs extends ReferencedWorkspaceFileConnectionArgs {
  @Field(() => Boolean, { nullable: true })
  used?: boolean;
}
