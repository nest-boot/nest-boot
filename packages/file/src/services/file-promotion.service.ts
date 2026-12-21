import { extname } from "node:path";

import { CopyObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { BadRequestException, Injectable } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";

import { STORAGE_TOKEN_META_KEY } from "../file.constants.js";
import { MAX_FILE_SIZE } from "../file-upload-limits.constants.js";
import type { MatchedTemporarySource } from "../interfaces/matched-temporary-source.interface.js";
import type { PreparedFileUpload } from "../interfaces/prepared-file-upload.interface.js";
import { encodeStoragePath } from "../utils/encode-storage-path.util.js";
import { fileKeySegment } from "../utils/file-key-segment.util.js";
import { formatUtcDate } from "../utils/format-utc-date.util.js";
import { isS3NotFoundError } from "../utils/is-s-3-not-found-error.util.js";
import { isValidPathSegment } from "../utils/is-valid-path-segment.util.js";
import { normalizeMimeType } from "../utils/normalize-mime-type.util.js";
import { resolveExternalContentType } from "../utils/resolve-external-content-type.util.js";
import { resolveExternalExtension } from "../utils/resolve-external-extension.util.js";
import { resolveSafeContentDisposition } from "../utils/resolve-safe-content-disposition.util.js";
import { stripInternalUploadMetadata } from "../utils/strip-internal-upload-metadata.util.js";
import { tokensEqual } from "../utils/tokens-equal.util.js";
import { FileStorageClientService } from "./file-storage-client.service.js";

const PERMANENT_DIRECTORY = "files";

interface PrepareTemporaryCopyOptions {
  abortSignal: AbortSignal;
  callerSignal?: AbortSignal;
  deadline: number;
  explicitExtension?: string;
  target?: { id: string; date: Date };
}

/**
 * Internal collaborator validating staged `tmp/` objects and preparing conditional
 * `CopyObject` promotions into permanent `files/YYYY/MM/DD/<id>.<ext>` keys.
 */
@Injectable()
export class FilePromotionService {
  /**
   * Creates a FilePromotionService instance.
   * @param fileStorageClientService - Shared S3 client and upload policy owner.
   */
  constructor(
    private readonly fileStorageClientService: FileStorageClientService,
  ) {}

  /**
   * Validates a staged object in S3 and prepares a conditional copy to permanent storage.
   * @param staged - Staged temporary key or matched presigned temporary source.
   * @param options - Deadline, abort signals, optional extension override, and target identity.
   * @returns Prepared permanent upload metadata and deferred copy operation.
   */
  async prepareTemporaryCopy(
    staged: MatchedTemporarySource | string,
    options: PrepareTemporaryCopyOptions,
  ): Promise<PreparedFileUpload> {
    const { abortSignal, callerSignal, deadline, explicitExtension, target } =
      options;
    const { bucket, internalClient, internalClientBucket } =
      this.fileStorageClientService;

    const fromKey = typeof staged === "string" ? staged : staged.key;
    const source = this.fileStorageClientService.objectKey(fromKey);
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
    const effectiveMaxSize = this.fileStorageClientService.resolveSourceLimit(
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
    const toKey = `${PERMANENT_DIRECTORY}/${formatUtcDate(target?.date ?? new Date())}/${fileKeySegment(id)}.${resolvedExtension}`;
    const destination = this.fileStorageClientService.objectKey(toKey);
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
        await this.fileStorageClientService.runWithTimeout(
          callerSignal,
          remaining,
          (signal) => internalClient.send(command, { abortSignal: signal }),
        );
      },
    };
  }
}
