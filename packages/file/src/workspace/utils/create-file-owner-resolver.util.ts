import type { EntityCtor } from "@mikro-orm/core";
import { AuthContext, AuthWorkspace, type Workspace } from "@nest-boot/auth";
import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import type { FactoryProvider } from "@nestjs/common";

import type { FileReferenceOwner } from "../../interfaces/file-reference-owner.interface.js";
import { FileService } from "../../services/file.service.js";
import { FileConnection } from "../dtos/file.connection.js";
import { FileConnectionArgs } from "../dtos/file-connection.args.js";
import { requireWorkspace } from "./require-workspace.util.js";

/**
 * Creates the paginated files field for a registered workspace resource.
 * @param entity - GraphQL object and ORM entity that owns the references.
 * @returns Provider that exposes the field when workspace files are configured.
 */
export function createFileOwnerResolver(
  entity: EntityCtor<FileReferenceOwner>,
): FactoryProvider {
  @Resolver(() => entity)
  class FileOwnerResolver {
    constructor(private readonly fileService: FileService) {}

    @ResolveField(() => FileConnection)
    async files(
      @AuthWorkspace() workspace: Workspace | null,
      @Parent() owner: FileReferenceOwner,
      @Args() args: FileConnectionArgs,
    ) {
      return await this.fileService.listFiles(
        requireWorkspace(workspace),
        args,
        undefined,
        { owner },
      );
    }
  }

  return {
    provide: FileOwnerResolver,
    inject: [FileService, { token: AuthContext, optional: true }],
    useFactory: (files: FileService, auth?: AuthContext) =>
      auth ? new FileOwnerResolver(files) : null,
  };
}
