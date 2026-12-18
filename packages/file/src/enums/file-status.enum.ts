import type { GraphQLEnumOptions } from "@nest-boot/graphql";

/** Lifecycle of a managed object. Only ready files have a downloadable URL. */
export enum FileStatus {
  PENDING = "pending",
  PROCESSING = "processing",
  FAILED = "failed",
  READY = "ready",
  DELETING = "deleting",
}

/** GraphQL documentation for FileStatus. */
export const fileStatusEnum = {
  type: FileStatus,
  name: "FileStatus",
  description:
    "Processing and storage lifecycle status of a managed file. Only `READY` files expose a downloadable `url`.",
  valuesMap: {
    PENDING: {
      description: "File record has been created and is queued for ingestion.",
    },
    PROCESSING: {
      description:
        "File content is currently being downloaded, validated, and stored.",
    },
    FAILED: {
      description: "File ingestion or validation failed permanently.",
    },
    READY: {
      description:
        "File is stored and available for download via a signed URL.",
    },
    DELETING: {
      description:
        "File has been marked for deletion and is awaiting background object-storage cleanup.",
    },
  },
} satisfies GraphQLEnumOptions;
