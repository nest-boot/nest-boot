import { Entity, Filter, Index } from "@mikro-orm/decorators/legacy";
import { mixinUser } from "@nest-boot/auth";
import { HideField, ObjectType } from "@nest-boot/graphql";

import { FileStatus } from "../enums/file-status.enum.js";
import { File } from "./file.entity.js";

const kind = "user";

/** User-owned file stored in the shared file table. */
@Filter({
  name: "activeFile",
  cond: { status: FileStatus.READY, user: { $ne: null } },
  default: true,
})
@Index({ properties: ["user", "createdAt"] })
@Entity({ discriminatorValue: kind })
@ObjectType({
  isAbstract: true,
  description:
    "A managed file owned by a user account, with lifecycle status, reference tracking, and signed download URL.",
})
export class UserFile extends mixinUser(File, {
  policy: false,
  property: { nullable: true, deleteRule: "set null" },
}) {
  override readonly kind = kind;

  @HideField()
  get userId(): string | null {
    return this.user?.id ?? null;
  }
}
