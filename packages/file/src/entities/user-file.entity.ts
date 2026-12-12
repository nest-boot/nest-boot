import { Entity } from "@mikro-orm/decorators/legacy";
import { AuthResourceScope } from "@nest-boot/auth";
import { HideField, ObjectType } from "@nest-boot/graphql";

import { File } from "./file.entity.js";

/** User-owned file stored in the shared file table. */
@AuthResourceScope("user")
@Entity({ discriminatorValue: "user" })
@ObjectType({
  isAbstract: true,
  description:
    "A managed file owned by a user account, with lifecycle status, reference tracking, and signed download URL.",
})
export class UserFile extends File {
  @HideField()
  get userId(): string | null {
    return this.user?.id ?? null;
  }
}
