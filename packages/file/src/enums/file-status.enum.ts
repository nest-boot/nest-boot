import { registerEnumType } from "@nest-boot/graphql";

/** Lifecycle of a managed object. Only ready files have a downloadable URL. */
export enum FileStatus {
  PENDING = "pending",
  PROCESSING = "processing",
  FAILED = "failed",
  READY = "ready",
  DELETING = "deleting",
}

registerEnumType(FileStatus, { name: "FileStatus" });
