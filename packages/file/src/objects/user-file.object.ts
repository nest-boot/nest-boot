import type { Ref } from "@mikro-orm/core";
import type { User } from "@nest-boot/auth";
import { AuthResourceScope } from "@nest-boot/auth";
import { HideField, ObjectType } from "@nest-boot/graphql";

import type { File } from "../entities/file.entity.js";
import { FileObject } from "./file.object.js";

/** User-owned authorization and GraphQL view of a persisted File. */
@AuthResourceScope("user")
@ObjectType({
  isAbstract: true,
  description:
    "A managed file owned by a user account, with lifecycle status, reference tracking, and signed download URL.",
})
export class UserFile extends FileObject {
  @HideField()
  declare user: Ref<User>;

  constructor(file?: File) {
    super(file);
    if (file) {
      if (!file.user) {
        throw new Error("File has no user owner");
      }
      this.user = file.user;
    }
  }

  @HideField()
  get userId(): string {
    return this.user.id;
  }
}
