import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";

import { ReferencedUserFileConnectionArgs } from "../dtos/referenced-user-file-connection.args.js";
import { HasUserFileReferences } from "../interfaces/has-user-file-references.interface.js";
import { UserFileService } from "../services/user-file.service.js";
import type { UserFileReferenceOwner } from "../types/user-file-reference-owner.type.js";

@Resolver(() => HasUserFileReferences)
export class UserFileReferenceOwnerResolver {
  constructor(private readonly userFileService: UserFileService) {}

  @ResolveField({
    description: "Managed user files actively referenced by this resource.",
  })
  files(
    @Parent() owner: UserFileReferenceOwner,
    @Args() args: ReferencedUserFileConnectionArgs,
  ) {
    return this.userFileService.listUserFiles(args, undefined, { owner });
  }
}
