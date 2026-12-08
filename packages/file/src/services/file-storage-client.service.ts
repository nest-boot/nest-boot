import { Readable } from "node:stream";

import {
  AbortMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import picomatch from "picomatch";

import {
  DEFAULT_FILE_URL_EXPIRES_IN,
  DEFAULT_UPLOAD_TIMEOUT_MS,
  MODULE_OPTIONS_TOKEN,
  TEMPORARY_DIRECTORY,
} from "../file.constants.js";
import {
  DEFAULT_FILE_UPLOAD_LIMITS,
  MAX_FILE_SIZE,
} from "../file-upload-limits.constants.js";
import type { CompiledSsrfPolicy } from "../interfaces/compiled-ssrf-policy.interface.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import type { FileS3Options } from "../interfaces/file-s-3-options.interface.js";
import type { FileUploadLimit } from "../interfaces/file-upload-limit.interface.js";
import type { PresignGetObjectOptions } from "../interfaces/presign-get-object-options.interface.js";
import type { UploadFileOptions } from "../interfaces/upload-file-options.interface.js";
import type { FileData } from "../types/file-data.type.js";
import { asError } from "../utils/as-error.util.js";
import { compileSsrfPolicy } from "../utils/compile-ssrf-policy.util.js";
import { createS3ClientConfig } from "../utils/create-s-3-client-config.util.js";
import { destroyReadableSafely } from "../utils/destroy-readable-safely.util.js";
import { isValidLifetimeSeconds } from "../utils/is-valid-lifetime-seconds.util.js";
import { linkedAbortController } from "../utils/linked-abort-controller.util.js";
import { normalizeBucketEndpointUrl } from "../utils/normalize-bucket-endpoint-url.util.js";
import { normalizeMimeType } from "../utils/normalize-mime-type.util.js";
import { normalizeStoragePath } from "../utils/normalize-storage-path.util.js";
import { parseFileSize } from "../utils/parse-file-size.util.js";
import { raceWithAbortSignal } from "../utils/race-with-abort-signal.util.js";
import { resolveS3PrefixBaseUrl } from "../utils/resolve-s-3-prefix-base-url.util.js";
import { resolveSafeContentDisposition } from "../utils/resolve-safe-content-disposition.util.js";
import { uploadBody } from "../utils/upload-body.util.js";

interface CompiledUploadLimit {
  fileSize: number;
  matchesMimeType: (mimeType: string) => boolean;
}

interface PutObjectStreamOptions {
  maxBytes?: number;
  putOptions?: Omit<
    UploadFileOptions,
    "contentType" | "extension" | "signal" | "timeout"
  >;
  signal?: AbortSignal;
}

/**
 * Validates S3 configuration and constructs the public and internal S3 clients.
 * @param options - Optional S3 configuration.
 * @returns Resolved S3 clients, bucket identifiers, endpoint URL, and normalized root path.
 */
function createS3Clients(options?: FileS3Options) {
  const s3 = options ?? {};
  if (!s3.bucket?.trim()) {
    throw new Error("Storage bucket is required; set s3.bucket or S3_BUCKET");
  }
  if (Boolean(s3.accessKeyId) !== Boolean(s3.secretAccessKey)) {
    throw new Error(
      "Storage credentials require both accessKeyId and secretAccessKey",
    );
  }
  if (s3.bucketEndpoint && !s3.endpointUrl) {
    throw new Error("Storage bucketEndpoint requires endpointUrl");
  }

  const bucketEndpoint = s3.bucketEndpoint ?? false;
  const endpointUrl = normalizeBucketEndpointUrl(
    s3.endpointUrl,
    bucketEndpoint,
  );
  const internalBucketEndpoint = s3.internalBucketEndpoint ?? bucketEndpoint;
  const internalEndpointUrl = normalizeBucketEndpointUrl(
    s3.internalEndpointUrl ?? s3.endpointUrl,
    internalBucketEndpoint,
  );

  if (internalBucketEndpoint && !internalEndpointUrl) {
    throw new Error(
      "Storage internalBucketEndpoint requires internalEndpointUrl or endpointUrl",
    );
  }

  const bucket = s3.bucket.trim();
  const rootPath = normalizeStoragePath(s3.rootPath ?? "");
  const client = new S3Client(
    createS3ClientConfig(s3, endpointUrl, bucketEndpoint),
  );
  const clientBucket = bucketEndpoint && endpointUrl ? endpointUrl : bucket;
  const internalClientBucket =
    internalBucketEndpoint && internalEndpointUrl
      ? internalEndpointUrl
      : bucket;
  const internalClient =
    internalEndpointUrl === endpointUrl &&
    internalBucketEndpoint === bucketEndpoint
      ? client
      : new S3Client(
          createS3ClientConfig(s3, internalEndpointUrl, internalBucketEndpoint),
        );

  return {
    bucket,
    client,
    clientBucket,
    endpointUrl,
    internalClient,
    internalClientBucket,
    rootPath,
  };
}

/**
 * Validates and compiles upload size and MIME type rules into matcher predicates.
 * @param limits - Configured upload rules; defaults to `DEFAULT_FILE_UPLOAD_LIMITS`.
 * @returns Compiled upload limit rules evaluated in declaration order.
 */
function compileUploadLimits(
  limits?: readonly FileUploadLimit[],
): CompiledUploadLimit[] {
  const configuredLimits = limits ?? DEFAULT_FILE_UPLOAD_LIMITS;
  if (!Array.isArray(configuredLimits)) {
    throw new Error("Storage upload limits must be an array");
  }

  return (configuredLimits as readonly FileUploadLimit[]).map((limit) => {
    const fileSize = parseFileSize(limit.fileSize);
    if (fileSize > MAX_FILE_SIZE) {
      throw new Error(
        "Storage upload limit fileSize must be an integer between 1 byte and 1 GB",
      );
    }
    const rawPatterns: readonly unknown[] = Array.isArray(limit.mimeTypes)
      ? limit.mimeTypes
      : [""];
    if (
      rawPatterns.some(
        (pattern) => typeof pattern !== "string" || !pattern.trim(),
      )
    ) {
      throw new Error(
        "Storage upload limit mimeTypes must contain non-empty patterns",
      );
    }
    const patterns = (rawPatterns as readonly string[]).map((pattern) =>
      pattern.trim(),
    );
    if (patterns.some((pattern) => pattern.startsWith("!"))) {
      throw new Error("Storage upload limit mimeTypes must not use negation");
    }
    return {
      fileSize,
      matchesMimeType:
        patterns.length > 0
          ? picomatch(patterns, { nocase: true, nonegate: true })
          : () => false,
    };
  });
}

/**
 * Internal S3 client, upload policy, timeout, and low-level object operation owner
 * shared by temporary upload staging and permanent file promotion collaborators.
 */
@Injectable()
export class FileStorageClientService {
  readonly bucket: string;
  readonly client: S3Client;
  readonly clientBucket: string;
  readonly endpointUrl?: string;
  readonly internalClient: S3Client;
  readonly internalClientBucket: string;
  readonly rootPath: string;
  readonly ssrfPolicy: CompiledSsrfPolicy;
  readonly uploadExpiresIn: number;
  readonly uploadTimeout: number;

  private tmpBaseUrlsPromise?: Promise<{ clientBase: URL; internalBase?: URL }>;
  private readonly uploadLimits: CompiledUploadLimit[];

  /**
   * Creates a FileStorageClientService instance.
   * @param options - Resolved S3 and upload configuration options.
   */
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN)
    options: FileModuleOptions,
  ) {
    const resolvedClients = createS3Clients(options.s3);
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
   * Resolves a storage-relative path into an S3 object key prefixed by `rootPath`.
   * @param path - Storage-relative object path.
   * @returns Full S3 object key within the bucket.
   */
  objectKey(path: string): string {
    const relative = normalizeStoragePath(path);
    if (!relative) {
      throw new TypeError("Storage path must not be empty");
    }

    return this.rootPath ? `${this.rootPath}/${relative}` : relative;
  }

  /**
   * Resolves the configured maximum byte size for a content type.
   * @param contentType - Content type of the upload source.
   * @param errorMessage - Error message thrown when no limit matches the content type.
   * @returns Maximum permitted file size in bytes.
   */
  resolveSourceLimit(contentType: string, errorMessage: string): number {
    const normalizedType = normalizeMimeType(contentType);
    const matchedRule = this.uploadLimits.find((candidate) =>
      candidate.matchesMimeType(normalizedType),
    );
    if (!matchedRule) {
      throw new BadRequestException(errorMessage);
    }
    return matchedRule.fileSize;
  }

  /**
   * Executes an async storage operation under a linked timeout and optional external abort signal.
   * @param signal - Optional caller abort signal.
   * @param timeoutOverride - Optional positive integer timeout override in milliseconds.
   * @param operation - Async operation receiving the linked abort signal and effective timeout.
   * @returns Result of the async operation.
   */
  async runWithTimeout<T>(
    signal: AbortSignal | undefined,
    timeoutOverride: number | undefined,
    operation: (abortSignal: AbortSignal, timeoutMs: number) => Promise<T>,
  ): Promise<T> {
    let timeoutMs: number;
    if (timeoutOverride === undefined) {
      timeoutMs = this.uploadTimeout;
    } else {
      if (!Number.isSafeInteger(timeoutOverride) || timeoutOverride < 1) {
        throw new BadRequestException(
          "Storage upload timeout must be a positive integer",
        );
      }
      timeoutMs = timeoutOverride;
    }

    const timeoutError = new Error(
      `Storage upload timed out after ${String(timeoutMs)}ms`,
    );
    const { controller, dispose } = linkedAbortController(
      signal,
      timeoutMs,
      timeoutError,
    );

    try {
      return await raceWithAbortSignal(
        operation(controller.signal, timeoutMs),
        controller.signal,
      );
    } catch (error) {
      if (
        controller.signal.reason === timeoutError &&
        !(error instanceof BadRequestException)
      ) {
        throw timeoutError;
      }
      throw error;
    } finally {
      dispose();
    }
  }

  /**
   * Removes an object from S3 using the internal storage client.
   * @param key - Canonical storage-relative object key.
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
   * Generates a presigned GET URL for a managed storage object.
   * @param key - Canonical storage-relative object key.
   * @param options - Presign lifetime, optional signing date, and GET response overrides.
   * @returns Presigned GET URL string.
   */
  async presignGetObject(
    key: string,
    options: PresignGetObjectOptions,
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

  /**
   * Streams file data to S3 via AWS SDK multipart Upload with linked abort handling.
   * @param key - Canonical storage-relative target key.
   * @param contentType - Object MIME type.
   * @param data - File content as a string, buffer view, iterable, or stream.
   * @param options - Optional byte limit, S3 PutObject overrides, and abort signal.
   */
  async putObjectStream(
    key: string,
    contentType: string,
    data: FileData,
    options: PutObjectStreamOptions = {},
  ): Promise<void> {
    const { maxBytes, putOptions = {}, signal } = options;
    const {
      ContentDisposition: rawContentDisposition,
      encoding,
      leavePartsOnError,
      partSize,
      queueSize,
      ...putObjectOptions
    } = putOptions;
    const objectKey = this.objectKey(key);
    const body = uploadBody(data, encoding, maxBytes);
    if (body instanceof Readable && body.errored) {
      throw asError(body.errored);
    }
    const { controller, dispose } = linkedAbortController(signal);
    const destroySourceOnAbort = () => {
      const abortError = asError(
        controller.signal.reason ?? new Error("Upload aborted."),
      );
      if (body instanceof Readable) {
        destroyReadableSafely(body, abortError);
      }
      if (data instanceof Readable && data !== body) {
        destroyReadableSafely(data, abortError);
      }
    };
    if (controller.signal.aborted) {
      destroySourceOnAbort();
      dispose();
      throw asError(controller.signal.reason ?? new Error("Upload aborted."));
    }
    controller.signal.addEventListener("abort", destroySourceOnAbort, {
      once: true,
    });

    let multipartAborted = false;
    const cancellableClient = {
      config: this.internalClient.config,
      send: async (
        command: unknown,
        requestOptions?: { abortSignal?: AbortSignal },
      ) => {
        if (command instanceof AbortMultipartUploadCommand) {
          multipartAborted = true;
          return await this.internalClient.send(command, requestOptions);
        }
        if (command instanceof CreateMultipartUploadCommand) {
          const { controller: initController, dispose: disposeInit } =
            linkedAbortController(undefined, 10_000);
          const createPromise = this.internalClient.send(command, {
            ...requestOptions,
            abortSignal: initController.signal,
          });
          createPromise.then(
            (res) => {
              disposeInit();
              if (
                controller.signal.aborted &&
                !leavePartsOnError &&
                !multipartAborted &&
                res.UploadId
              ) {
                multipartAborted = true;
                void this.internalClient
                  .send(
                    new AbortMultipartUploadCommand({
                      Bucket: this.internalClientBucket,
                      Key: objectKey,
                      UploadId: res.UploadId,
                    }),
                  )
                  .catch(() => undefined);
              }
            },
            () => {
              disposeInit();
            },
          );
          return await createPromise;
        }
        return await this.internalClient.send(
          command as Parameters<S3Client["send"]>[0],
          {
            ...requestOptions,
            abortSignal: controller.signal,
          },
        );
      },
    } as S3Client;

    const safeDisposition = resolveSafeContentDisposition(
      contentType,
      rawContentDisposition,
    );
    const upload = new Upload({
      client: cancellableClient,
      params: {
        ...putObjectOptions,
        Bucket: this.internalClientBucket,
        CacheControl: putObjectOptions.CacheControl ?? "no-store",
        ...(safeDisposition ? { ContentDisposition: safeDisposition } : {}),
        Key: objectKey,
        Body: body,
        ContentType: contentType,
      },
      abortController: controller,
      leavePartsOnError,
      partSize,
      queueSize,
    });

    try {
      await upload.done();
    } finally {
      controller.signal.removeEventListener("abort", destroySourceOnAbort);
      dispose();
    }
  }

  /**
   * Resolves and caches the public and internal S3 base URLs for the `tmp/` prefix.
   * @returns Resolved `clientBase` and optional `internalBase` URLs.
   */
  async getTmpBaseUrls(): Promise<{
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
}
