import type { Ref } from "@mikro-orm/core";
import {
  AuthWorkspace,
  AuthWorkspaceMember,
  can,
  type Workspace,
  WorkspaceMember,
} from "@nest-boot/auth";
import {
  Args,
  ID,
  Mutation,
  Parent,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { ParseUUIDPipe } from "@nestjs/common";

import { FileStatus } from "../enums/file-status.enum.js";
import { CreateWorkspaceFileInput } from "../inputs/create-workspace-file.input.js";
import { UpdateWorkspaceFileInput } from "../inputs/update-workspace-file.input.js";
import { WorkspaceFile } from "../objects/workspace-file.object.js";
import { WorkspaceFileService } from "../services/workspace-file.service.js";

@Resolver(() => WorkspaceFile)
export class WorkspaceFileResolver {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {}

  @ResolveField(() => String, { nullable: true })
  async url(@Parent() file: WorkspaceFile) {
    if (file.status !== FileStatus.READY) {
      return null;
    }
    return await this.workspaceFileService.signWorkspaceFileUrl(file);
  }

  @Mutation(() => WorkspaceFile)
  async createWorkspaceFile(@Args("input") input: CreateWorkspaceFileInput) {
    return await this.workspaceFileService.importWorkspaceFile(input, {
      background: true,
    });
  }

  @Mutation(() => WorkspaceFile)
  async updateWorkspaceFile(
    @Args("id", { type: () => ID }, new ParseUUIDPipe())
    id: string,
    @Args("input") input: UpdateWorkspaceFileInput,
  ) {
    return await this.workspaceFileService.updateWorkspaceFile(id, input);
  }

  @Mutation(() => ID)
  async deleteWorkspaceFile(
    @Args("id", { type: () => ID }, new ParseUUIDPipe())
    id: string,
  ) {
    return await this.workspaceFileService.deleteWorkspaceFile(id);
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async createdBy(
    @Parent() entity: WorkspaceFile,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(entity.createdBy, workspace, member);
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async lastModifiedBy(
    @Parent() entity: WorkspaceFile,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(entity.lastModifiedBy, workspace, member);
  }

  private async resolveActor(
    actor: Ref<WorkspaceMember> | null,
    workspace: Workspace | null,
    member: WorkspaceMember | null,
  ) {
    if (!actor || !workspace) {
      return null;
    }
    if (actor.id === member?.id) {
      return member;
    }
    if (!can("read", WorkspaceMember)) {
      return null;
    }
    const target = await actor.load({ dataloader: true });
    return target?.workspaceId === workspace.id && can("read", target)
      ? target
      : null;
  }
}
