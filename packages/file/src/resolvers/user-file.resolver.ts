import { AuthUser, can, User, UserService } from "@nest-boot/auth";
import {
  Args,
  ID,
  Mutation,
  Parent,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { ParseUUIDPipe } from "@nestjs/common";

import { FileStatus } from "../enums/file-status.enum.js";
import { CreateUserFileInput } from "../inputs/create-user-file.input.js";
import { UpdateUserFileInput } from "../inputs/update-user-file.input.js";
import { UserFile } from "../objects/user-file.object.js";
import { UserFileService } from "../services/user-file.service.js";

@Resolver(() => UserFile)
export class UserFileResolver {
  constructor(
    private readonly userFileService: UserFileService,
    private readonly userService: UserService,
  ) {}

  @ResolveField(() => String, { nullable: true })
  async url(@Parent() file: UserFile) {
    if (file.status !== FileStatus.READY) {
      return null;
    }
    return await this.userFileService.signUserFileUrl(file);
  }

  @ResolveField(() => User, { nullable: true })
  async user(
    @Parent() entity: UserFile,
    @AuthUser() currentUser: User | null,
  ): Promise<User | null> {
    if (currentUser?.id === entity.user.id) {
      return currentUser;
    }
    return can("read", User)
      ? await this.userService.getUser(entity.user.id)
      : null;
  }

  @Mutation(() => UserFile)
  async createUserFile(@Args("input") input: CreateUserFileInput) {
    return await this.userFileService.importUserFile(input, {
      background: true,
    });
  }

  @Mutation(() => UserFile)
  async updateUserFile(
    @Args("id", { type: () => ID }, new ParseUUIDPipe())
    id: string,
    @Args("input") input: UpdateUserFileInput,
  ) {
    return await this.userFileService.updateUserFile(id, input);
  }

  @Mutation(() => ID)
  async deleteUserFile(
    @Args("id", { type: () => ID }, new ParseUUIDPipe())
    id: string,
  ) {
    return await this.userFileService.deleteUserFile(id);
  }
}
