import { Field, HideField, ID, Int, ObjectType } from "@nest-boot/graphql";

import type { File } from "../entities/file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";

/** Shared public file metadata projected from the persistence File entity. */
@ObjectType({ isAbstract: true })
export abstract class FileObject {
  @Field(() => ID)
  declare id: string;

  @Field(() => Date, { nullable: true })
  lastModifiedAt: Date | null = null;

  @Field(() => String)
  declare filename: string;

  @Field(() => String, { nullable: true })
  mimeType: string | null = null;

  @Field(() => Int, { nullable: true })
  size: number | null = null;

  @Field(() => String, { nullable: true })
  alt: string | null = null;

  @HideField()
  storageKey: string | null = null;

  @Field(() => FileStatus)
  declare status: FileStatus;

  @Field(() => Boolean)
  isUsed = false;

  @Field(() => Date)
  declare createdAt: Date;

  @Field(() => Date)
  declare updatedAt: Date;

  constructor(file?: File) {
    if (file) {
      this.id = file.id;
      this.lastModifiedAt = file.lastModifiedAt ?? null;
      this.filename = file.filename;
      this.mimeType = file.mimeType ?? null;
      this.size = file.size ?? null;
      this.alt = file.alt ?? null;
      this.storageKey = file.storageKey ?? null;
      this.status = file.status;
      this.isUsed = file.isUsed ?? false;
      this.createdAt = file.createdAt;
      this.updatedAt = file.updatedAt;
    }
  }
}
