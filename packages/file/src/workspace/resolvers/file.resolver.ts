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
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { ParseUUIDPipe } from "@nestjs/common";

import { FileStatus } from "../../enums/file-status.enum.js";
import { FileService } from "../../services/file.service.js";
import { CreateFileInput } from "../dtos/create-file.input.js";
import { FileConnection } from "../dtos/file.connection.js";
import { UpdateFileInput } from "../dtos/update-file.input.js";
import { WorkspaceFileConnectionArgs } from "../dtos/workspace-file-connection.args.js";
import { File } from "../entities/file.entity.js";
import { requireWorkspace } from "../utils/require-workspace.util.js";

@Resolver(() => File)
export class FileResolver {
  constructor(private readonly fileService: FileService) {}

  @Query(() => FileConnection)
  async files(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: WorkspaceFileConnectionArgs,
  ) {
    return await this.fileService.list(requireWorkspace(workspace), args);
  }

  @Query(() => File, { nullable: true })
  async file(
    @AuthWorkspace() workspace: Workspace | null,
    @Args("id", { type: () => ID }, new ParseUUIDPipe())
    id: string,
  ) {
    return await this.fileService.get(requireWorkspace(workspace), id);
  }

  @ResolveField(() => String, { nullable: true })
  async url(
    @Parent() file: File,
    @AuthWorkspace() workspace: Workspace | null,
  ) {
    if (file.status !== FileStatus.READY) {
      return null;
    }
    return await this.fileService.signFileUrl(
      requireWorkspace(workspace),
      file,
    );
  }

  @Mutation(() => File)
  async createFile(
    @AuthWorkspace() workspace: Workspace | null,
    @Args("input") input: CreateFileInput,
  ) {
    return await this.fileService.importFile(
      requireWorkspace(workspace),
      input,
      { background: true },
    );
  }

  @Mutation(() => File)
  async updateFile(
    @AuthWorkspace() workspace: Workspace | null,
    @Args("id", { type: () => ID }, new ParseUUIDPipe())
    id: string,
    @Args("input") input: UpdateFileInput,
  ) {
    return await this.fileService.update(
      requireWorkspace(workspace),
      id,
      input,
    );
  }

  @Mutation(() => ID)
  async deleteFile(
    @AuthWorkspace() workspace: Workspace | null,
    @Args("id", { type: () => ID }, new ParseUUIDPipe())
    id: string,
  ) {
    return await this.fileService.delete(requireWorkspace(workspace), id);
  }
  @ResolveField(() => WorkspaceMember, { nullable: true })
  async createdBy(
    @Parent() entity: File,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(entity.createdBy, workspace, member);
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async lastModifiedBy(
    @Parent() entity: File,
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
