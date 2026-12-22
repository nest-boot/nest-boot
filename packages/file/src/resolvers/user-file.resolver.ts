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

import { UserFile } from "../entities/user-file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";
import { CreateUserFileInput } from "../inputs/create-user-file.input.js";
import { UpdateUserFileInput } from "../inputs/update-user-file.input.js";
import { UserFileService } from "../services/user-file.service.js";

@Resolver(() => UserFile)
export class UserFileResolver {
  constructor(
    private readonly userFileService: UserFileService,
    private readonly userService: UserService,
  ) {}

  @ResolveField(() => Boolean, {
    cost: 1,
    description:
      "Whether at least one domain resource currently holds an active reference to this file.",
  })
  async used(@Parent() file: UserFile): Promise<boolean> {
    return await this.userFileService.isUserFileUsed(file);
  }

  @ResolveField(() => String, {
    nullable: true,
    description:
      "Short-lived signed download URL for the file. Null unless `status` is `READY`.",
  })
  async url(@Parent() file: UserFile) {
    if (file.status !== FileStatus.READY) {
      return null;
    }
    return await this.userFileService.signUserFileUrl(file);
  }

  @ResolveField(() => User, {
    nullable: true,
    description:
      "The user account that owns this file, or null if the caller is not permitted to read that user record.",
  })
  async user(
    @Parent() entity: UserFile,
    @AuthUser() currentUser: User | null,
  ): Promise<User | null> {
    if (!entity.user) {
      return null;
    }
    if (currentUser?.id === entity.user.id) {
      return currentUser;
    }
    return can("read", User)
      ? await this.userService.getUser(entity.user.id)
      : null;
  }

  @Mutation(() => UserFile, {
    description:
      "Imports a staged source URL into a user-owned managed file and schedules background ingestion.",
  })
  async createUserFile(
    @Args("input", {
      description: "The source URL and optional display metadata for the file.",
    })
    input: CreateUserFileInput,
  ) {
    return await this.userFileService.importUserFile(input, {
      background: true,
    });
  }

  @Mutation(() => UserFile, {
    description:
      "Updates the display filename or alternative text of a user-owned file.",
  })
  async updateUserFile(
    @Args(
      "id",
      {
        type: () => ID,
        description: "The ID of the user file to update.",
      },
      new ParseUUIDPipe(),
    )
    id: string,
    @Args("input", {
      description: "The partial metadata fields to update on the user file.",
    })
    input: UpdateUserFileInput,
  ) {
    return await this.userFileService.updateUserFile(id, input);
  }

  @Mutation(() => ID, {
    description:
      "Marks an unreferenced user-owned file for deletion and background storage cleanup, returning its ID.",
  })
  async deleteUserFile(
    @Args(
      "id",
      {
        type: () => ID,
        description: "The ID of the user file to delete.",
      },
      new ParseUUIDPipe(),
    )
    id: string,
  ) {
    return await this.userFileService.deleteUserFile(id);
  }
}
