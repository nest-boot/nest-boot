import { extname } from "node:path";

import {
  CopyObjectCommand,
  HeadObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { BadRequestException } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";

import { STORAGE_TOKEN_META_KEY } from "../file.constants.js";
import { MAX_FILE_SIZE } from "../file-upload-limits.constants.js";
import type { CompiledUploadLimit } from "../interfaces/compiled-upload-limit.interface.js";
import type { MatchedTemporarySource } from "../interfaces/matched-temporary-source.interface.js";
import type { PreparedFileUpload } from "../interfaces/prepared-file-upload.interface.js";
import { encodeStoragePath } from "./encode-storage-path.util.js";
import { formatUtcDate } from "./format-utc-date.util.js";
import { isS3NotFoundError } from "./is-s-3-not-found-error.util.js";
import { isValidPathSegment } from "./is-valid-path-segment.util.js";
import { normalizeMimeType } from "./normalize-mime-type.util.js";
import { resolveExternalContentType } from "./resolve-external-content-type.util.js";
import { resolveExternalExtension } from "./resolve-external-extension.util.js";
import { resolveObjectKey } from "./resolve-object-key.util.js";
import { resolveSafeContentDisposition } from "./resolve-safe-content-disposition.util.js";
import { resolveUploadSourceLimit } from "./resolve-upload-source-limit.util.js";
import { runWithUploadTimeout } from "./run-with-upload-timeout.util.js";
import { stripInternalUploadMetadata } from "./strip-internal-upload-metadata.util.js";
import { tokensEqual } from "./tokens-equal.util.js";

const PERMANENT_DIRECTORY = "files";

interface PrepareTemporaryCopyParams {
  abortSignal: AbortSignal;
  bucket: string;
  callerSignal: AbortSignal | undefined;
  deadline: number;
  explicitExtension: string | undefined;
  internalClient: S3Client;
  internalClientBucket: string;
  rootPath: string;
  staged: MatchedTemporarySource | string;
  target: { id: string; date: Date } | undefined;
  uploadLimits: readonly CompiledUploadLimit[];
}

/**
 * Validates a staged object in S3 and prepares a conditional copy to permanent storage.
 * @param params - S3 client, bucket/rootPath config, staged source, upload limits, and target identity.
 * @returns Prepared permanent upload metadata and deferred copy operation.
 */
export async function prepareTemporaryCopy(
  params: PrepareTemporaryCopyParams,
): Promise<PreparedFileUpload> {
  const {
    abortSignal,
    bucket,
    callerSignal,
    deadline,
    explicitExtension,
    internalClient,
    internalClientBucket,
    rootPath,
    staged,
    target,
    uploadLimits,
  } = params;

  const fromKey = typeof staged === "string" ? staged : staged.key;
  const source = resolveObjectKey(rootPath, fromKey);
  let sourceMetadata;
  try {
    sourceMetadata = await internalClient.send(
      new HeadObjectCommand({
        Bucket: internalClientBucket,
        Key: source,
      }),
      { abortSignal },
    );
  } catch (error: unknown) {
    if (isS3NotFoundError(error)) {
      throw new BadRequestException("Temporary file not found");
    }
    throw error;
  }

  const storedToken = sourceMetadata.Metadata?.[STORAGE_TOKEN_META_KEY];
  if (
    typeof staged !== "string" &&
    (typeof storedToken !== "string" ||
      !tokensEqual(storedToken, staged.queryDigest))
  ) {
    throw new BadRequestException("Invalid or expired temporary file URL");
  }

  if (sourceMetadata.ContentLength === undefined) {
    throw new Error(`S3 did not return a content length for ${fromKey}`);
  }

  if (sourceMetadata.ContentLength > MAX_FILE_SIZE) {
    throw new BadRequestException("File exceeds the 1 GB limit");
  }

  const contentType = resolveExternalContentType(
    sourceMetadata.ContentType
      ? normalizeMimeType(sourceMetadata.ContentType)
      : undefined,
    fromKey,
  );
  const effectiveMaxSize = resolveUploadSourceLimit(
    uploadLimits,
    contentType,
    "The uploaded file does not meet the requirements",
  );
  if (sourceMetadata.ContentLength > effectiveMaxSize) {
    throw new BadRequestException("Temporary file exceeds maximum size");
  }

  const stagedExtension = extname(fromKey).replace(/^\.+/, "");
  const resolvedExtension =
    explicitExtension ??
    (stagedExtension && isValidPathSegment(stagedExtension)
      ? stagedExtension
      : resolveExternalExtension(contentType, fromKey));
  const id = target?.id ?? uuidv7();
  const toKey = `${PERMANENT_DIRECTORY}/${formatUtcDate(target?.date ?? new Date())}/${id}.${resolvedExtension}`;
  const destination = resolveObjectKey(rootPath, toKey);
  const copySource = `${bucket}/${encodeStoragePath(source)}`;
  const copyDisposition = resolveSafeContentDisposition(
    contentType,
    sourceMetadata.ContentDisposition,
  );

  if (!sourceMetadata.ETag) {
    throw new Error("S3 did not return an ETag for the temporary file");
  }
  const cleanMetadata = stripInternalUploadMetadata(sourceMetadata.Metadata);
  const command = new CopyObjectCommand({
    Bucket: internalClientBucket,
    CacheControl: sourceMetadata.CacheControl ?? "no-store",
    ...(copyDisposition ? { ContentDisposition: copyDisposition } : {}),
    ...(sourceMetadata.ContentEncoding
      ? { ContentEncoding: sourceMetadata.ContentEncoding }
      : {}),
    ...(sourceMetadata.ContentLanguage
      ? { ContentLanguage: sourceMetadata.ContentLanguage }
      : {}),
    ContentType: contentType,
    CopySource: copySource,
    CopySourceIfMatch: sourceMetadata.ETag,
    Key: destination,
    ...(cleanMetadata ? { Metadata: cleanMetadata } : {}),
    MetadataDirective: "REPLACE",
  });
  return {
    id,
    key: toKey,
    contentType,
    size: sourceMetadata.ContentLength,
    copy: async () => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error("Storage upload timed out before promotion");
      }
      await runWithUploadTimeout(remaining, callerSignal, remaining, (signal) =>
        internalClient.send(command, { abortSignal: signal }),
      );
    },
  };
}
