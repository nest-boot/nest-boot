import type { EntityCtor } from "@mikro-orm/core";
import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";

import { ReferencedUserFileConnectionArgs } from "../dtos/referenced-user-file-connection.args.js";
import { ReferencedWorkspaceFileConnectionArgs } from "../dtos/referenced-workspace-file-connection.args.js";
import { UserFileConnection } from "../dtos/user-file.connection.js";
import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";
import { UserFileService } from "../services/user-file.service.js";
import { WorkspaceFileService } from "../services/workspace-file.service.js";
import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";
import { resolveFileOwnerScope } from "./resolve-file-owner-scope.util.js";

/**
 * Creates a native NestJS resolver class exposing the paginated `files` field
 * for a registered user-scoped or workspace-scoped GraphQL object entity.
 * @param entity - GraphQL object and ORM entity that owns the file references.
 * @param expectedScope - Optional expected scope to validate against entity metadata.
 * @returns Resolver class provider for the entity's ownership scope.
 * @throws {Error} When `expectedScope` does not match the entity's resolved ownership scope.
 */
export function createFileOwnerResolver(
  entity: EntityCtor<FileReferenceOwner>,
  expectedScope?: "user" | "workspace",
): Type {
  const scope = resolveFileOwnerScope(entity);
  if (expectedScope && scope !== expectedScope) {
    const targetModule =
      scope === "user" ? "UserFileModule" : "WorkspaceFileModule";
    throw new Error(
      `File reference owner "${entity.name}" belongs to the "${scope}" scope; register it via ${targetModule}.forFeature([${entity.name}])`,
    );
  }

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

    return UserFileOwnerResolver;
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

  return WorkspaceFileOwnerResolver;
}
