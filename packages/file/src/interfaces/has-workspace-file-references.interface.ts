import { Field, InterfaceType } from "@nest-boot/graphql";

import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";

@InterfaceType({
  description: "A resource with references to managed workspace files.",
})
export abstract class HasWorkspaceFileReferences {
  @Field(() => WorkspaceFileConnection, {
    description:
      "Managed workspace files actively referenced by this resource.",
  })
  declare files: WorkspaceFileConnection;
}
