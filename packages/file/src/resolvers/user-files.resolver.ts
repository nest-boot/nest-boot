import { User } from "@nest-boot/auth";
import { Args, ID, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import { ParseUUIDPipe } from "@nestjs/common";

import { UserFileConnection } from "../dtos/user-file.connection.js";
import { UserFileConnectionArgs } from "../dtos/user-file-connection.args.js";
import { UserFile } from "../entities/user-file.entity.js";
import { UserFileService } from "../services/user-file.service.js";

@Resolver(() => User)
export class UserFilesResolver {
  constructor(private readonly userFileService: UserFileService) {}

  @ResolveField(() => UserFile, {
    nullable: true,
    description:
      "Finds a managed file owned by this user by ID, or returns null if not found.",
  })
  async file(
    @Parent() user: User,
    @Args(
      "id",
      {
        type: () => ID,
        description: "The ID of the user file to fetch.",
      },
      new ParseUUIDPipe(),
    )
    id: string,
  ) {
    return await this.userFileService.getUserFile(id, user);
  }

  @ResolveField(() => UserFileConnection, {
    description:
      "Managed files owned by this user, with cursor pagination and optional reference-status filtering.",
  })
  async files(@Parent() user: User, @Args() args: UserFileConnectionArgs) {
    return await this.userFileService.listUserFiles(args, undefined, { user });
  }
}
