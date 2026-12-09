import type { EntityCtor } from "@mikro-orm/core";
import {
  Args,
  createDynamicResolver,
  Parent,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import type { Provider } from "@nestjs/common";

import { ReferencedUserFileConnectionArgs } from "../dtos/referenced-user-file-connection.args.js";
import { ReferencedWorkspaceFileConnectionArgs } from "../dtos/referenced-workspace-file-connection.args.js";
import { UserFileConnection } from "../dtos/user-file.connection.js";
import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";
import { UserFileService } from "../services/user-file.service.js";
import { WorkspaceFileService } from "../services/workspace-file.service.js";
import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";
import { fileResolverProviders } from "./file-resolver-providers.util.js";
import { resolveFileOwnerScope } from "./resolve-file-owner-scope.util.js";

/**
 * Creates the paginated files field for a registered user or workspace resource.
 * @param entity - GraphQL object and ORM entity that owns the references.
 * @returns Provider that exposes the field when the corresponding file scope is enabled.
 */
export function createFileOwnerResolver(
  entity: EntityCtor<FileReferenceOwner>,
): Provider[] {
  const scope = resolveFileOwnerScope(entity);

  if (scope === "user") {
    @Resolver(() => entity)
    class UserFileOwnerResolver {
      constructor(private readonly userFileService: UserFileService) {}

      @ResolveField(() => UserFileConnection, {
        description: "Managed user files actively referenced by this resource.",
      })
      async files(
        @Parent() owner: FileReferenceOwner,
        @Args() args: ReferencedUserFileConnectionArgs,
      ) {
        return await this.userFileService.listUserFiles(args, undefined, {
          owner,
        });
      }
    }

    const { resolver, provider } = createDynamicResolver(
      UserFileOwnerResolver,
      {
        inject: [UserFileService],
        useFactory: (files: UserFileService | null) => ({ enabled: !!files }),
      },
    );
    return [resolver, provider];
  }

  @Resolver(() => entity)
  class WorkspaceFileOwnerResolver {
    constructor(private readonly workspaceFileService: WorkspaceFileService) {}

    @ResolveField(() => WorkspaceFileConnection, {
      description:
        "Managed workspace files actively referenced by this resource.",
    })
    async files(
      @Parent() owner: FileReferenceOwner,
      @Args() args: ReferencedWorkspaceFileConnectionArgs,
    ) {
      return await this.workspaceFileService.listWorkspaceFiles(
        args,
        undefined,
        { owner },
      );
    }
  }

  return fileResolverProviders(WorkspaceFileOwnerResolver, "workspace");
}
