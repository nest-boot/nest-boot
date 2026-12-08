import { ArgsType, Field } from "@nest-boot/graphql";

import { ReferencedWorkspaceFileConnectionArgs } from "./referenced-workspace-file-connection.args.js";

@ArgsType()
export class WorkspaceFileConnectionArgs extends ReferencedWorkspaceFileConnectionArgs {
  @Field(() => Boolean, {
    nullable: true,
    description:
      "Optional filter by reference status: `true` returns only files referenced by a workspace resource, `false` returns only unreferenced files, and omitting it returns both.",
  })
  used?: boolean;
}
