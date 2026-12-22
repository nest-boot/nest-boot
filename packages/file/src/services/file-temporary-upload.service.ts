import { extname } from "node:path";

import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { BadRequestException, Injectable } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";

import type { TemporaryFileUpload } from "../dtos/temporary-file-upload.object.js";
import {
  STORAGE_TOKEN_META_KEY,
  TEMPORARY_DIRECTORY,
} from "../file.constants.js";
import type { TemporaryFileUploadCreateInput } from "../inputs/temporary-file-upload-create.input.js";
import type { MatchedTemporarySource } from "../interfaces/matched-temporary-source.interface.js";
import type { UploadFileOptions } from "../interfaces/upload-file-options.interface.js";
import type { FileData } from "../types/file-data.type.js";
import { asError } from "../utils/as-error.util.js";
import { assertUnexpiredPresignedQuery } from "../utils/assert-unexpired-presigned-query.util.js";
import { decodeTemporarySuffix } from "../utils/decode-temporary-suffix.util.js";
import { ensureNonEmptyStream } from "../utils/ensure-non-empty-stream.util.js";
import { ensureTrailingSlash } from "../utils/ensure-trailing-slash.util.js";
import { fetchExternalFile } from "../utils/fetch-external-file.util.js";
import { getFilePreviewHeaders } from "../utils/get-file-preview-headers.util.js";
import { hashTemporaryResourceQuery } from "../utils/hash-temporary-resource-query.util.js";
import { isTemporaryFileKey } from "../utils/is-temporary-file-key.util.js";
import { normalizeMimeType } from "../utils/normalize-mime-type.util.js";
import { raceWithAbortSignal } from "../utils/race-with-abort-signal.util.js";
import { resolveExternalContentType } from "../utils/resolve-external-content-type.util.js";
import { resolveExternalExtension } from "../utils/resolve-external-extension.util.js";
import { resolveUploadExtension } from "../utils/resolve-upload-extension.util.js";
import { FileStorageClientService } from "./file-storage-client.service.js";

const STORAGE_TOKEN_META_HEADER = `x-amz-meta-${STORAGE_TOKEN_META_KEY}`;

/**
 * Internal collaborator owning `tmp/` presigned POST upload generation, temporary
 * resource URL matching, SSRF-guarded remote fetching, and server-side staging.
 */
@Injectable()
export class FileTemporaryUploadService {
  /**
   * Creates a FileTemporaryUploadService instance.
   * @param fileStorageClientService - Shared S3 client and upload policy owner.
   */
  constructor(
    private readonly fileStorageClientService: FileStorageClientService,
  ) {}

  /**
   * Creates a presigned POST upload target in `tmp/` together with its temporary readable `resourceUrl`.
   * @param file - Requested file name, byte size, and MIME type.
   * @returns Presigned POST URL, temporary `resourceUrl`, and ordered form fields.
   */
  async createTemporaryFileUploadUrl(
    file: TemporaryFileUploadCreateInput,
  ): Promise<TemporaryFileUpload> {
    if (
      typeof file !== "object" ||
      file === null ||
      typeof file.name !== "string" ||
      !file.name.trim() ||
      typeof file.mimeType !== "string" ||
      !file.mimeType.trim() ||
      typeof file.fileSize !== "number" ||
      !Number.isSafeInteger(file.fileSize) ||
      file.fileSize < 1
    ) {
      throw new BadRequestException("Invalid temporary file upload request");
    }

    const extension = extname(file.name);
    if (extension.includes("/") || extension.includes("\\")) {
      throw new BadRequestException("Invalid temporary file upload request");
    }

    const normalizedMimeType = normalizeMimeType(file.mimeType);
    const maxFileSize = this.fileStorageClientService.resolveSourceLimit(
      normalizedMimeType,
      "The uploaded file does not meet the requirements",
    );
    if (file.fileSize > maxFileSize) {
      throw new BadRequestException(
        "The uploaded file does not meet the requirements",
      );
    }

    const preview = getFilePreviewHeaders(normalizedMimeType);
    const key = `${TEMPORARY_DIRECTORY}/${uuidv7()}${extension}`;
    const objectKey = this.fileStorageClientService.objectKey(key);
    const { bucket, client, endpointUrl, uploadExpiresIn } =
      this.fileStorageClientService;
    const resourceUrl = await this.fileStorageClientService.presignGetObject(
      key,
      {
        expiresIn: uploadExpiresIn,
        ResponseCacheControl: "no-store",
        ...preview,
      },
    );
    const promotionToken = hashTemporaryResourceQuery(
      new URL(resourceUrl).search,
    );
    const presigned = await createPresignedPost(client, {
      Bucket: bucket,
      Key: objectKey,
      Expires: uploadExpiresIn,
      Conditions: [
        ["eq", "$bucket", bucket],
        ["eq", "$key", objectKey],
        ["content-length-range", 1, maxFileSize],
        ["eq", "$Cache-Control", "no-store"],
        ["eq", "$Content-Disposition", preview.ResponseContentDisposition],
        ["eq", "$Content-Type", preview.ResponseContentType],
        ["eq", "$success_action_status", "201"],
        ["eq", `$${STORAGE_TOKEN_META_HEADER}`, promotionToken],
      ],
      Fields: {
        "Cache-Control": "no-store",
        "Content-Disposition": preview.ResponseContentDisposition,
        "Content-Type": preview.ResponseContentType,
        success_action_status: "201",
        [STORAGE_TOKEN_META_HEADER]: promotionToken,
      },
    });

    return {
      url:
        client.config.bucketEndpoint && endpointUrl
          ? ensureTrailingSlash(endpointUrl)
          : presigned.url,
      resourceUrl,
      fields: [
        { name: "key", value: presigned.fields.key },
        ...Object.entries(presigned.fields)
          .filter(([name]) => name !== "key")
          .map(([name, value]) => ({ name, value })),
      ],
    };
  }

  /**
   * Identifies a temporary file by its storage-relative key or presigned resource URL.
   * @param keyOrUrl - A storage-relative file key or an absolute HTTP(S) URL.
   * @returns Whether the key or URL matches this storage instance's temporary file format.
   */
  async isTemporaryFile(keyOrUrl: string): Promise<boolean> {
    const parsed = URL.parse(keyOrUrl);
    if (!parsed) {
      return isTemporaryFileKey(keyOrUrl);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }

    return (
      (await this.matchTemporaryResourceUrl(
        keyOrUrl,
        AbortSignal.timeout(this.fileStorageClientService.uploadTimeout),
      )) !== undefined
    );
  }

  /**
   * Matches an unexpired presigned GET `resourceUrl` for managed keys under `tmp/`.
   * @param url - Candidate temporary resource URL.
   * @param abortSignal - Abort signal bound to the current operation deadline.
   * @returns Matched temporary key and query digest, or `undefined` for non-managed URLs.
   */
  async matchTemporaryResourceUrl(
    url: string,
    abortSignal: AbortSignal,
  ): Promise<MatchedTemporarySource | undefined> {
    if (abortSignal.aborted) {
      throw asError(abortSignal.reason ?? new Error("Upload aborted."));
    }
    if (url.startsWith("/")) {
      throw new BadRequestException("Invalid file source URL");
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new BadRequestException("Invalid file source URL");
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new BadRequestException("Invalid file source URL");
    }

    const { clientBase, internalBase } = await raceWithAbortSignal(
      this.fileStorageClientService.getTmpBaseUrls(),
      abortSignal,
    );

    if (
      parsed.origin === clientBase.origin &&
      parsed.pathname.startsWith(clientBase.pathname)
    ) {
      const key = decodeTemporarySuffix(
        parsed.pathname.slice(clientBase.pathname.length),
      );
      assertUnexpiredPresignedQuery(parsed);
      return {
        key,
        queryDigest: hashTemporaryResourceQuery(parsed.search),
      };
    }

    if (
      parsed.origin === internalBase?.origin &&
      parsed.pathname.startsWith(internalBase.pathname)
    ) {
      throw new BadRequestException("Invalid or expired temporary file URL");
    }

    return undefined;
  }

  /**
   * Fetches an external HTTP(S) resource under the SSRF policy and stages it into `tmp/`.
   * @param url - External HTTP(S) URL to import.
   * @param abortSignal - Deadline-bounded abort signal.
   * @param deadline - Monotonic operation deadline timestamp in milliseconds.
   * @param resumable - Whether to presign a resumable `resourceUrl` and store its token digest.
   * @returns Staged temporary key and optional resumable presigned `url`.
   */
  async stageExternalFile(
    url: string,
    abortSignal: AbortSignal,
    deadline: number,
    resumable: boolean,
  ): Promise<{ key: string; url?: string }> {
    const remainingTimeoutMs = Math.max(1, deadline - Date.now());
    let resolvedContentType: string | undefined;
    const fetched = await fetchExternalFile(url, {
      resolveMaxFileSize: ({ contentType, pathname }) => {
        const effectiveType = resolveExternalContentType(contentType, pathname);
        resolvedContentType = effectiveType;
        return this.fileStorageClientService.resolveSourceLimit(
          effectiveType,
          "The remote file does not meet the requirements",
        );
      },
      signal: abortSignal,
      ssrf: this.fileStorageClientService.ssrfPolicy,
      timeout: remainingTimeoutMs,
    });

    try {
      const contentType =
        resolvedContentType ??
        resolveExternalContentType(fetched.contentType, fetched.pathname);
      if (resolvedContentType === undefined) {
        this.fileStorageClientService.resolveSourceLimit(
          contentType,
          "The remote file does not meet the requirements",
        );
      }

      const extension = resolveExternalExtension(contentType, fetched.pathname);
      const nonEmptyStream = await ensureNonEmptyStream(fetched.stream);
      const key = `${TEMPORARY_DIRECTORY}/${uuidv7()}.${extension}`;
      abortSignal.throwIfAborted();
      const resourceUrl = resumable
        ? await this.fileStorageClientService.presignGetObject(key, {
            expiresIn: this.fileStorageClientService.uploadExpiresIn,
            ResponseCacheControl: "no-store",
            ResponseContentType: contentType,
            ResponseContentDisposition: "attachment",
          })
        : undefined;
      await this.fileStorageClientService.putObjectStream(
        key,
        contentType,
        nonEmptyStream,
        {
          putOptions: resourceUrl
            ? {
                Metadata: {
                  [STORAGE_TOKEN_META_KEY]: hashTemporaryResourceQuery(
                    new URL(resourceUrl).search,
                  ),
                },
              }
            : {},
          signal: abortSignal,
        },
      );
      return { key, url: resourceUrl };
    } catch (error) {
      if (!fetched.stream.destroyed) {
        fetched.stream.destroy();
      }
      throw error;
    }
  }

  /**
   * Uploads server-side data directly into `tmp/<uuid>.<ext>`.
   * @param data - File content as a string, buffer view, iterable, or stream.
   * @param options - Content type, optional extension, and S3 write options.
   * @param abortSignal - Deadline-bounded abort signal for the staging write.
   * @returns Canonical storage-relative temporary key (for example `"tmp/<uuid>.png"`).
   */
  async stageFile(
    data: FileData,
    options: UploadFileOptions,
    abortSignal: AbortSignal,
  ): Promise<string> {
    const { contentType, extension, ...restOptions } = options;
    delete restOptions.signal;
    delete restOptions.timeout;
    const resolvedExtension = resolveUploadExtension(contentType, extension);
    const key = `${TEMPORARY_DIRECTORY}/${uuidv7()}.${resolvedExtension}`;

    const maxBytes = this.fileStorageClientService.resolveSourceLimit(
      resolveExternalContentType(normalizeMimeType(contentType), key),
      "The uploaded file does not meet the requirements",
    );
    await this.fileStorageClientService.putObjectStream(
      key,
      contentType,
      data,
      {
        maxBytes,
        putOptions: restOptions,
        signal: abortSignal,
      },
    );
    return key;
  }
}
