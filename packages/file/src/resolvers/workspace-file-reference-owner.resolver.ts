import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";

import { ReferencedWorkspaceFileConnectionArgs } from "../dtos/referenced-workspace-file-connection.args.js";
import { HasWorkspaceFileReferences } from "../interfaces/has-workspace-file-references.interface.js";
import { WorkspaceFileService } from "../services/workspace-file.service.js";
import type { WorkspaceFileReferenceOwner } from "../types/workspace-file-reference-owner.type.js";

@Resolver(() => HasWorkspaceFileReferences)
export class WorkspaceFileReferenceOwnerResolver {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {}

  @ResolveField({
    description:
      "Managed workspace files actively referenced by this resource.",
  })
  files(
    @Parent() owner: WorkspaceFileReferenceOwner,
    @Args() args: ReferencedWorkspaceFileConnectionArgs,
  ) {
    return this.workspaceFileService.listWorkspaceFiles(args, undefined, {
      owner,
    });
  }
}
