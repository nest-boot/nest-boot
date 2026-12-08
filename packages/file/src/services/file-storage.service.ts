import {
  DeleteObjectCommand,
  GetObjectCommand,
  type GetObjectCommandInput,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";

import type { TemporaryFileUpload } from "../dtos/temporary-file-upload.object.js";
import {
  DEFAULT_FILE_URL_EXPIRES_IN,
  DEFAULT_UPLOAD_TIMEOUT_MS,
  MODULE_OPTIONS_TOKEN,
  STORAGE_TOKEN_META_KEY,
  TEMPORARY_DIRECTORY,
} from "../file.constants.js";
import type { TemporaryFileUploadInput } from "../inputs/temporary-file-upload.input.js";
import type { CompiledSsrfPolicy } from "../interfaces/compiled-ssrf-policy.interface.js";
import type { CompiledUploadLimit } from "../interfaces/compiled-upload-limit.interface.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import type { MatchedTemporarySource } from "../interfaces/matched-temporary-source.interface.js";
import type { PreparedFileUpload } from "../interfaces/prepared-file-upload.interface.js";
import type { UploadFileOptions } from "../interfaces/upload-file-options.interface.js";
import type { FileData } from "../types/file-data.type.js";
import type { FileUploadSource } from "../types/file-upload-source.type.js";
import { compileSsrfPolicy } from "../utils/compile-ssrf-policy.util.js";
import { compileUploadLimits } from "../utils/compile-upload-limits.util.js";
import { createPresignedTemporaryUpload } from "../utils/create-presigned-temporary-upload.util.js";
import { ensureNonEmptyStream } from "../utils/ensure-non-empty-stream.util.js";
import { fetchExternalFile } from "../utils/fetch-external-file.util.js";
import { hashTemporaryResourceQuery } from "../utils/hash-temporary-resource-query.util.js";
import { isTemporaryFileKey } from "../utils/is-temporary-file-key.util.js";
import { isValidLifetimeSeconds } from "../utils/is-valid-lifetime-seconds.util.js";
import { matchTemporaryResourceUrl } from "../utils/match-temporary-resource-url.util.js";
import { normalizeMimeType } from "../utils/normalize-mime-type.util.js";
import { prepareTemporaryCopy } from "../utils/prepare-temporary-copy.util.js";
import { putObjectStream } from "../utils/put-object-stream.util.js";
import { resolveExternalContentType } from "../utils/resolve-external-content-type.util.js";
import { resolveExternalExtension } from "../utils/resolve-external-extension.util.js";
import { resolveObjectKey } from "../utils/resolve-object-key.util.js";
import { resolveS3PrefixBaseUrl } from "../utils/resolve-s-3-prefix-base-url.util.js";
import { resolveS3StorageClients } from "../utils/resolve-s-3-storage-clients.util.js";
import { resolveUploadExtension } from "../utils/resolve-upload-extension.util.js";
import { resolveUploadSourceLimit } from "../utils/resolve-upload-source-limit.util.js";
import { runWithUploadTimeout } from "../utils/run-with-upload-timeout.util.js";

interface InternalPresignGetOptions extends Omit<
  GetObjectCommandInput,
  "Bucket" | "Key"
> {
  expiresIn: number;
  signingDate?: Date;
}

/**
 * Unified S3-compatible object storage service enforcing a fixed `tmp/` and
 * `files/YYYY/MM/DD/` layout, zero-bandwidth temporary URL promotion, SSRF-safe
 * and external URL imports.
 */
@Injectable()
export class FileStorageService {
  readonly bucket: string;
  readonly rootPath: string;

  private readonly client: S3Client;
  private readonly clientBucket: string;
  private readonly endpointUrl?: string;
  private readonly internalClient: S3Client;
  private readonly internalClientBucket: string;
  private readonly ssrfPolicy: CompiledSsrfPolicy;
  private tmpBaseUrlsPromise?: Promise<{ clientBase: URL; internalBase?: URL }>;
  private readonly uploadExpiresIn: number;
  private readonly uploadLimits: CompiledUploadLimit[];
  private readonly uploadTimeout: number;

  /**
   * Creates a FileStorageService instance.
   * @param options - Resolved S3 and upload configuration options.
   */
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN)
    options: FileModuleOptions,
  ) {
    const resolvedClients = resolveS3StorageClients(options.s3);
    this.bucket = resolvedClients.bucket;
    this.client = resolvedClients.client;
    this.clientBucket = resolvedClients.clientBucket;
    this.endpointUrl = resolvedClients.endpointUrl;
    this.internalClient = resolvedClients.internalClient;
    this.internalClientBucket = resolvedClients.internalClientBucket;
    this.rootPath = resolvedClients.rootPath;

    const upload = options.upload;
    this.uploadExpiresIn = upload?.expiresIn ?? DEFAULT_FILE_URL_EXPIRES_IN;
    if (!isValidLifetimeSeconds(this.uploadExpiresIn)) {
      throw new Error(
        "Storage upload expiry must be between 1 and 604800 seconds",
      );
    }
    this.uploadTimeout = upload?.timeout ?? DEFAULT_UPLOAD_TIMEOUT_MS;
    if (!Number.isSafeInteger(this.uploadTimeout) || this.uploadTimeout < 1) {
      throw new Error("Storage upload timeout must be a positive integer");
    }
    this.uploadLimits = compileUploadLimits(upload?.limits);
    this.ssrfPolicy = compileSsrfPolicy(upload?.ssrf);
  }

  /** Releases resources held by the AWS SDK clients. */
  onApplicationShutdown(): void {
    for (const client of new Set([this.client, this.internalClient])) {
      client.destroy();
    }
  }

  /**
   * Removes the object after the retention worker has locked its File record.
   * @param key - Storage key recorded in the pending or deleting File.
   */
  async deleteObject(key: string): Promise<void> {
    await this.internalClient.send(
      new DeleteObjectCommand({
        Bucket: this.internalClientBucket,
        Key: this.objectKey(key),
      }),
    );
  }

  /**
   * Creates a presigned POST upload target in `tmp/` together with its temporary readable `resourceUrl`.
   * @param file - Requested file name, byte size, and MIME type.
   * @returns Presigned POST URL, temporary `resourceUrl`, and ordered form fields.
   */
  async createTemporaryFileUploadUrl(
    file: TemporaryFileUploadInput,
  ): Promise<TemporaryFileUpload> {
    return await createPresignedTemporaryUpload({
      bucket: this.bucket,
      client: this.client,
      clientBucket: this.clientBucket,
      endpointUrl: this.endpointUrl,
      expiresIn: this.uploadExpiresIn,
      file,
      rootPath: this.rootPath,
      uploadLimits: this.uploadLimits,
    });
  }

  /**
   * Identifies a temporary file by its storage-relative key or presigned resource URL.
   * Signature verification and object lookup happen during managed file promotion.
   * @param keyOrUrl - A storage-relative file key or an absolute HTTP(S) URL.
   * @returns Whether the key or URL matches this storage instance's temporary file format.
   * @throws {BadRequestException} If a URL under this bucket's temporary path is invalid or expired.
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
      (await matchTemporaryResourceUrl(
        keyOrUrl,
        AbortSignal.timeout(this.uploadTimeout),
        () => this.getTmpBaseUrls(),
      )) !== undefined
    );
  }

  /**
   * Stages the input and validates the temporary object before the caller locks its File.
   * @param source - Signed temporary URL, external URL, or server-side upload.
   * @param inTransaction - Only already-staged URLs can be promoted in an owner transaction.
   * @param destination - Stable identity of an already accepted import.
   * @param destination.id - File UUID used in the permanent key.
   * @param destination.date - Creation date used for the permanent key prefix across retries.
   * @returns The destination metadata and a conditional copy to run after recording it.
   */
  async prepareUpload(
    source: FileUploadSource,
    inTransaction: boolean,
    destination?: { id: string; date: Date },
  ): Promise<PreparedFileUpload> {
    const uploadOptions = "data" in source ? source.options : undefined;
    const explicitExtension =
      uploadOptions?.extension === undefined
        ? undefined
        : resolveUploadExtension(
            uploadOptions.contentType,
            uploadOptions.extension,
          );

    return await runWithUploadTimeout(
      this.uploadTimeout,
      uploadOptions?.signal,
      uploadOptions?.timeout,
      async (abortSignal, timeoutMs) => {
        const deadline = Date.now() + timeoutMs;
        let stagedUrl: string | undefined;
        let staged: string | MatchedTemporarySource | undefined;
        if ("url" in source) {
          staged = await matchTemporaryResourceUrl(
            source.url,
            abortSignal,
            () => this.getTmpBaseUrls(),
          );
        }
        if (!staged) {
          if (inTransaction) {
            throw new BadRequestException(
              "Stage the file before opening a database transaction",
            );
          }
          if ("url" in source) {
            const temporary = await this.stageExternalFile(
              source.url,
              abortSignal,
              deadline,
              destination !== undefined,
            );
            staged = temporary.key;
            stagedUrl = temporary.url;
          } else {
            staged = await this.stageFile(
              source.data,
              source.options,
              abortSignal,
            );
          }
        }
        const upload = await prepareTemporaryCopy({
          abortSignal,
          bucket: this.bucket,
          callerSignal: uploadOptions?.signal,
          deadline,
          explicitExtension,
          internalClient: this.internalClient,
          internalClientBucket: this.internalClientBucket,
          rootPath: this.rootPath,
          staged,
          target: destination,
          uploadLimits: this.uploadLimits,
        });
        return { ...upload, ...(stagedUrl && { stagedUrl }) };
      },
    );
  }

  private async stageExternalFile(
    url: string,
    abortSignal: AbortSignal,
    deadline: number,
    resumable: boolean,
  ) {
    const remainingTimeoutMs = Math.max(1, deadline - Date.now());
    let resolvedContentType: string | undefined;
    const fetched = await fetchExternalFile(url, {
      resolveMaxFileSize: ({ contentType, pathname }) => {
        const effectiveType = resolveExternalContentType(contentType, pathname);
        resolvedContentType = effectiveType;
        return resolveUploadSourceLimit(
          this.uploadLimits,
          effectiveType,
          "The remote file does not meet the requirements",
        );
      },
      signal: abortSignal,
      ssrf: this.ssrfPolicy,
      timeout: remainingTimeoutMs,
    });

    try {
      const contentType =
        resolvedContentType ??
        resolveExternalContentType(fetched.contentType, fetched.pathname);
      if (resolvedContentType === undefined) {
        resolveUploadSourceLimit(
          this.uploadLimits,
          contentType,
          "The remote file does not meet the requirements",
        );
      }

      const extension = resolveExternalExtension(contentType, fetched.pathname);
      const nonEmptyStream = await ensureNonEmptyStream(fetched.stream);
      const key = `${TEMPORARY_DIRECTORY}/${uuidv7()}.${extension}`;
      abortSignal.throwIfAborted();
      const resourceUrl = resumable
        ? await this.presignGetObject(key, {
            expiresIn: this.uploadExpiresIn,
            ResponseCacheControl: "no-store",
            ResponseContentType: contentType,
            ResponseContentDisposition: "attachment",
          })
        : undefined;
      await putObjectStream({
        bucket: this.internalClientBucket,
        client: this.internalClient,
        contentType,
        data: nonEmptyStream,
        objectKey: this.objectKey(key),
        options: resourceUrl
          ? {
              Metadata: {
                [STORAGE_TOKEN_META_KEY]: hashTemporaryResourceQuery(
                  new URL(resourceUrl).search,
                ),
              },
            }
          : {},
        signal: abortSignal,
      });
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
  private async stageFile(
    data: FileData,
    options: UploadFileOptions,
    abortSignal: AbortSignal,
  ): Promise<string> {
    const { contentType, extension, ...restOptions } = options;
    delete restOptions.signal;
    delete restOptions.timeout;
    const resolvedExtension = resolveUploadExtension(contentType, extension);
    const key = `${TEMPORARY_DIRECTORY}/${uuidv7()}.${resolvedExtension}`;

    const maxBytes = resolveUploadSourceLimit(
      this.uploadLimits,
      resolveExternalContentType(normalizeMimeType(contentType), key),
      "The uploaded file does not meet the requirements",
    );
    await putObjectStream({
      bucket: this.internalClientBucket,
      client: this.internalClient,
      contentType,
      data,
      maxBytes,
      objectKey: this.objectKey(key),
      options: restOptions,
      signal: abortSignal,
    });
    return key;
  }

  /**
   * Generates a presigned GET URL for a managed storage object.
   * @param key - Canonical storage-relative object key.
   * @param options - Presign lifetime, optional signing date, and GET response overrides.
   * @returns Presigned GET URL string.
   */
  async presignGetObject(
    key: string,
    options: InternalPresignGetOptions,
  ): Promise<string> {
    const { expiresIn, signingDate, ...getObjectOptions } = options;

    return await getSignedUrl(
      this.client,
      new GetObjectCommand({
        ...getObjectOptions,
        Bucket: this.clientBucket,
        Key: this.objectKey(key),
      }),
      {
        expiresIn,
        ...(signingDate === undefined ? {} : { signingDate }),
      },
    );
  }

  private async getTmpBaseUrls(): Promise<{
    clientBase: URL;
    internalBase?: URL;
  }> {
    if (!this.tmpBaseUrlsPromise) {
      const tmpPrefix = this.objectKey(TEMPORARY_DIRECTORY);
      const externalPromise = resolveS3PrefixBaseUrl(
        this.client,
        this.clientBucket,
        tmpPrefix,
      );
      const pending =
        this.internalClient === this.client
          ? externalPromise.then((clientBase) => ({ clientBase }))
          : Promise.all([
              externalPromise,
              resolveS3PrefixBaseUrl(
                this.internalClient,
                this.internalClientBucket,
                tmpPrefix,
              ),
            ]).then(([clientBase, internalBase]) => ({
              clientBase,
              internalBase,
            }));
      this.tmpBaseUrlsPromise = pending.catch((error: unknown) => {
        this.tmpBaseUrlsPromise = undefined;
        throw error;
      });
    }
    return await this.tmpBaseUrlsPromise;
  }

  private objectKey(path: string): string {
    return resolveObjectKey(this.rootPath, path);
  }
}
