import { AuthWorkspace, Can, type Workspace } from '@nest-boot/auth';
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';
import { ParseUUIDPipe } from '@nestjs/common';

import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import { CreateFileInput } from '../dtos/create-file.input.js';
import { FileConnection } from '../dtos/file.connection.js';
import { UpdateFileInput } from '../dtos/update-file.input.js';
import { WorkspaceFileConnectionArgs } from '../dtos/workspace-file-connection.args.js';
import { File } from '../entities/file.entity.js';
import { FileService } from '../services/file.service.js';

@Resolver(() => File)
export class FileResolver extends mixinAuditResolver() {
  constructor(private readonly fileService: FileService) {
    super();
  }

  @Can('read', File)
  @Query(() => FileConnection)
  async files(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: WorkspaceFileConnectionArgs,
  ) {
    return await this.fileService.list(workspace, args);
  }

  @Can('read', File)
  @Query(() => File, { nullable: true })
  async file(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new ParseUUIDPipe())
    id: string,
  ) {
    return await this.fileService.get(workspace, id);
  }

  @ResolveField(() => String)
  async url(
    @Parent() file: File,
    @AuthWorkspace() workspace: Workspace | null,
  ) {
    return await this.fileService.signUrl(requireWorkspace(workspace).id, file);
  }

  @Can('create', File)
  @Mutation(() => File)
  async createFile(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateFileInput,
  ) {
    return await this.fileService.create(workspace, input);
  }

  @Can('update', File)
  @Mutation(() => File)
  async updateFile(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new ParseUUIDPipe())
    id: string,
    @Args('input') input: UpdateFileInput,
  ) {
    return await this.fileService.update(workspace, id, input);
  }

  @Can('delete', File)
  @Mutation(() => ID)
  async deleteFile(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new ParseUUIDPipe())
    id: string,
  ) {
    return await this.fileService.delete(workspace, id);
  }
}
