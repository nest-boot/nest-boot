import { Field, HideField, ID, Int, ObjectType } from "@nest-boot/graphql";

import type { File } from "../entities/file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";

/** Shared public file metadata projected from the persistence File entity. */
@ObjectType({ isAbstract: true })
export abstract class FileObject {
  @Field(() => ID, {
    description: "The file's unique UUIDv7 identifier.",
  })
  declare id: string;

  @Field(() => Date, {
    nullable: true,
    description:
      "When the file metadata was last modified, in UTC. Null if never modified after creation.",
  })
  lastModifiedAt: Date | null = null;

  @Field(() => String, {
    description: "Original or updated display file name including extension.",
  })
  declare filename: string;

  @Field(() => String, {
    nullable: true,
    description:
      "Detected MIME media type of the stored file (such as `image/png`). Null until ingestion finishes.",
  })
  mimeType: string | null = null;

  @Field(() => Int, {
    nullable: true,
    description:
      "Size of the stored file in bytes. Null until ingestion finishes.",
  })
  size: number | null = null;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional alternative text describing the file for accessibility. Null if unset.",
  })
  alt: string | null = null;

  @HideField()
  storageKey: string | null = null;

  @Field(() => FileStatus, {
    description: "Current ingestion or deletion lifecycle status of the file.",
  })
  declare status: FileStatus;

  @Field(() => Boolean, {
    description:
      "Whether at least one domain resource currently holds an active reference to this file.",
  })
  isUsed = false;

  @Field(() => Date, {
    description: "When the file record was created, in UTC.",
  })
  declare createdAt: Date;

  @Field(() => Date, {
    description: "When the file record was last updated, in UTC.",
  })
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
