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

import { WorkspaceFile } from "../entities/workspace-file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";
import { CreateWorkspaceFileInput } from "../inputs/create-workspace-file.input.js";
import { UpdateWorkspaceFileInput } from "../inputs/update-workspace-file.input.js";
import { WorkspaceFileService } from "../services/workspace-file.service.js";

@Resolver(() => WorkspaceFile)
export class WorkspaceFileResolver {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {}

  @ResolveField(() => Boolean, {
    cost: 1,
    description:
      "Whether at least one domain resource currently holds an active reference to this file.",
  })
  async used(@Parent() file: WorkspaceFile): Promise<boolean> {
    return await this.workspaceFileService.isWorkspaceFileUsed(file);
  }

  @ResolveField(() => String, {
    nullable: true,
    description:
      "Short-lived signed download URL for the workspace file. Null unless `status` is `READY`.",
  })
  async url(@Parent() file: WorkspaceFile) {
    if (file.status !== FileStatus.READY) {
      return null;
    }
    return await this.workspaceFileService.signWorkspaceFileUrl(file);
  }

  @Mutation(() => WorkspaceFile, {
    description:
      "Imports a staged source URL into a workspace-owned managed file and schedules background ingestion.",
  })
  async createWorkspaceFile(
    @Args("input", {
      description:
        "The source URL and optional display metadata for the workspace file.",
    })
    input: CreateWorkspaceFileInput,
  ) {
    return await this.workspaceFileService.importWorkspaceFile(input, {
      background: true,
    });
  }

  @Mutation(() => WorkspaceFile, {
    description:
      "Updates the display filename or alternative text of a workspace-owned file.",
  })
  async updateWorkspaceFile(
    @Args(
      "id",
      {
        type: () => ID,
        description: "The ID of the workspace file to update.",
      },
      new ParseUUIDPipe(),
    )
    id: string,
    @Args("input", {
      description:
        "The partial metadata fields to update on the workspace file.",
    })
    input: UpdateWorkspaceFileInput,
  ) {
    return await this.workspaceFileService.updateWorkspaceFile(id, input);
  }

  @Mutation(() => ID, {
    description:
      "Marks an unreferenced workspace-owned file for deletion and background storage cleanup, returning its ID.",
  })
  async deleteWorkspaceFile(
    @Args(
      "id",
      {
        type: () => ID,
        description: "The ID of the workspace file to delete.",
      },
      new ParseUUIDPipe(),
    )
    id: string,
  ) {
    return await this.workspaceFileService.deleteWorkspaceFile(id);
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      "The workspace member who created the file. Null if created by a system process or if the member is not readable by the caller.",
  })
  async createdBy(
    @Parent() entity: WorkspaceFile,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await this.resolveActor(entity.createdBy, workspace, member);
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      "The workspace member who last modified the file metadata. Null if never modified or if the member is not readable by the caller.",
  })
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
