import { UserService, WorkspaceService } from "@nest-boot/auth";
import { createDynamicResolver } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";

import { UserFileService } from "../services/user-file.service.js";
import { WorkspaceFileService } from "../services/workspace-file.service.js";

/**
 * Registers the file entrypoints supported by the enabled file and identity scopes.
 * @param resolver - Resolver exposing the operations or relationship.
 * @param scope - File ownership scope.
 * @returns The resolver entry and configuration providers.
 */
export function fileResolverProviders(
  resolver: Type<object>,
  scope: "user" | "workspace",
) {
  const entry = createDynamicResolver(resolver, {
    inject:
      scope === "user"
        ? [UserFileService, UserService]
        : [WorkspaceFileService, WorkspaceService],
    useFactory: (
      files: UserFileService | WorkspaceFileService | null,
      identity: UserService | WorkspaceService | null,
    ) => ({
      enabled: !!files && !!identity,
    }),
  });
  return [{ provide: resolver, useClass: entry.resolver }, entry.provider];
}
