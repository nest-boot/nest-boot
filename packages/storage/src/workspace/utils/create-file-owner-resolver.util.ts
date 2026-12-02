import type { EntityCtor } from "@mikro-orm/core";
import { AuthWorkspace, type Workspace } from "@nest-boot/auth";
import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import type { FactoryProvider } from "@nestjs/common";

import { FileConnection } from "../dtos/file.connection.js";
import { FileConnectionArgs } from "../dtos/file-connection.args.js";
import type { WorkspaceFileOwner } from "../interfaces/workspace-file-owner.interface.js";
import { FileService } from "../services/file.service.js";

/**
 * Creates the paginated files field for a registered workspace resource.
 * @param entity - GraphQL object and ORM entity that owns the references.
 * @returns Provider that exposes the field when workspace files are configured.
 */
export function createFileOwnerResolver(
  entity: EntityCtor<WorkspaceFileOwner>,
): FactoryProvider {
  @Resolver(() => entity)
  class FileOwnerResolver {
    constructor(private readonly fileService: FileService) {}

    @ResolveField(() => FileConnection)
    async files(
      @AuthWorkspace() workspace: Workspace | null,
      @Parent() owner: WorkspaceFileOwner,
      @Args() args: FileConnectionArgs,
    ) {
      return await this.fileService.list(workspace, args, owner);
    }
  }

  return {
    provide: FileOwnerResolver,
    inject: [FileService],
    useFactory: (files: FileService | null) =>
      files && new FileOwnerResolver(files),
  };
}
