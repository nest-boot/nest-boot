import { User } from "@nest-boot/auth";
import { Args, ID, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import { ParseUUIDPipe } from "@nestjs/common";

import { UserFileConnection } from "../dtos/user-file.connection.js";
import { UserFileConnectionArgs } from "../dtos/user-file-connection.args.js";
import { UserFile } from "../objects/user-file.object.js";
import { UserFileService } from "../services/user-file.service.js";

@Resolver(() => User)
export class UserFilesResolver {
  constructor(private readonly userFileService: UserFileService) {}

  @ResolveField(() => UserFile, { nullable: true })
  async file(
    @Parent() user: User,
    @Args("id", { type: () => ID }, new ParseUUIDPipe())
    id: string,
  ) {
    return await this.userFileService.getUserFile(id, user);
  }

  @ResolveField(() => UserFileConnection)
  async files(@Parent() user: User, @Args() args: UserFileConnectionArgs) {
    return await this.userFileService.listUserFiles(args, undefined, { user });
  }
}
