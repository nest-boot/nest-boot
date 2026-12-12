import { Workspace } from "@nest-boot/auth";
import { Args, ID, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import { ParseUUIDPipe } from "@nestjs/common";

import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";
import { WorkspaceFileConnectionArgs } from "../dtos/workspace-file-connection.args.js";
import { WorkspaceFile } from "../entities/workspace-file.entity.js";
import { WorkspaceFileService } from "../services/workspace-file.service.js";

@Resolver(() => Workspace)
export class WorkspaceFilesResolver {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {}

  @ResolveField(() => WorkspaceFile, {
    nullable: true,
    description:
      "Finds a managed file owned by this workspace by UUID, or returns null if not found.",
  })
  async file(
    @Parent() workspace: Workspace,
    @Args(
      "id",
      {
        type: () => ID,
        description: "The UUID of the workspace file to fetch.",
      },
      new ParseUUIDPipe(),
    )
    id: string,
  ) {
    return await this.workspaceFileService.getWorkspaceFile(id, workspace);
  }

  @ResolveField(() => WorkspaceFileConnection, {
    description:
      "Managed files owned by this workspace, with cursor pagination and optional reference-status filtering.",
  })
  async files(
    @Parent() workspace: Workspace,
    @Args() args: WorkspaceFileConnectionArgs,
  ) {
    return await this.workspaceFileService.listWorkspaceFiles(args, undefined, {
      workspace,
    });
  }
}
