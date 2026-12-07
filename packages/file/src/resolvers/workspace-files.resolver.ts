import { Workspace } from "@nest-boot/auth";
import { Args, ID, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import { ParseUUIDPipe } from "@nestjs/common";

import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";
import { WorkspaceFileConnectionArgs } from "../dtos/workspace-file-connection.args.js";
import { WorkspaceFile } from "../objects/workspace-file.object.js";
import { WorkspaceFileService } from "../services/workspace-file.service.js";

@Resolver(() => Workspace)
export class WorkspaceFilesResolver {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {}

  @ResolveField(() => WorkspaceFile, { nullable: true })
  async file(
    @Parent() workspace: Workspace,
    @Args("id", { type: () => ID }, new ParseUUIDPipe())
    id: string,
  ) {
    return await this.workspaceFileService.getWorkspaceFile(id, workspace);
  }

  @ResolveField(() => WorkspaceFileConnection)
  async files(
    @Parent() workspace: Workspace,
    @Args() args: WorkspaceFileConnectionArgs,
  ) {
    return await this.workspaceFileService.listWorkspaceFiles(args, undefined, {
      workspace,
    });
  }
}
