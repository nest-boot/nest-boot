import { BadRequestException, Injectable } from "@nestjs/common";

import type { TemporaryFileUpload } from "../dtos/temporary-file-upload.object.js";
import type { TemporaryFileUploadCreateInput } from "../inputs/temporary-file-upload-create.input.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import type { MatchedTemporarySource } from "../interfaces/matched-temporary-source.interface.js";
import type { PreparedFileUpload } from "../interfaces/prepared-file-upload.interface.js";
import type { PresignGetObjectOptions } from "../interfaces/presign-get-object-options.interface.js";
import type { UploadFileInput } from "../interfaces/upload-file-input.interface.js";
import type { FileUploadSource } from "../types/file-upload-source.type.js";
import { resolveUploadExtension } from "../utils/resolve-upload-extension.util.js";
import { FilePromotionService } from "./file-promotion.service.js";
import { FileStorageClientService } from "./file-storage-client.service.js";
import { FileTemporaryUploadService } from "./file-temporary-upload.service.js";

/**
 * Unified S3-compatible object storage facade coordinating client operations,
 * `tmp/` staging, and conditional promotion to permanent `files/YYYY/MM/DD/` keys.
 */
@Injectable()
export class FileStorageService {
  readonly bucket: string;
  readonly rootPath: string;

  /**
   * Creates a FileStorageService instance from its internal DI collaborators.
   * @param fileStorageClientService - Shared S3 client and upload policy owner.
   * @param fileTemporaryUploadService - Temporary upload and staging collaborator.
   * @param filePromotionService - Temporary-to-permanent conditional promotion collaborator.
   */
  constructor(
    private readonly fileStorageClientService: FileStorageClientService,
    private readonly fileTemporaryUploadService: FileTemporaryUploadService,
    private readonly filePromotionService: FilePromotionService,
  ) {
    this.bucket = fileStorageClientService.bucket;
    this.rootPath = fileStorageClientService.rootPath;
  }

  /**
   * Builds a standalone FileStorageService graph directly from module options.
   * @param options - S3 and upload configuration options.
   * @returns Configured FileStorageService instance.
   */
  static fromOptions(options: FileModuleOptions): FileStorageService {
    const clientService = new FileStorageClientService(options);
    return new FileStorageService(
      clientService,
      new FileTemporaryUploadService(clientService),
      new FilePromotionService(clientService),
    );
  }

  /**
   * Removes the object after the retention worker has locked its File record.
   * @param key - Storage key recorded in the pending or deleting File.
   */
  async deleteObject(key: string): Promise<void> {
    await this.fileStorageClientService.deleteObject(key);
  }

  /**
   * Creates a presigned POST upload target in `tmp/` together with its temporary readable `resourceUrl`.
   * @param file - Requested file name, byte size, and MIME type.
   * @returns Presigned POST URL, temporary `resourceUrl`, and ordered form fields.
   */
  async createTemporaryFileUploadUrl(
    file: TemporaryFileUploadCreateInput,
  ): Promise<TemporaryFileUpload> {
    return await this.fileTemporaryUploadService.createTemporaryFileUploadUrl(
      file,
    );
  }

  /**
   * Streams server data to staging under the configured upload policy.
   * @param input - Upload data and options without a display name.
   * @returns Storage-relative temporary key.
   */
  async uploadTemporaryFile(
    input: Omit<UploadFileInput, "filename">,
  ): Promise<string> {
    const { data, ...options } = input;
    return await this.fileStorageClientService.runWithTimeout(
      options.signal,
      options.timeout,
      (signal) =>
        this.fileTemporaryUploadService.stageFile(data, options, signal),
    );
  }

  /**
   * Identifies a temporary file by its storage-relative key or presigned resource URL.
   * Signature verification and object lookup happen during managed file promotion.
   * @param keyOrUrl - A storage-relative file key or an absolute HTTP(S) URL.
   * @returns Whether the key or URL matches this storage instance's temporary file format.
   * @throws {BadRequestException} If a URL under this bucket's temporary path is invalid or expired.
   */
  async isTemporaryFile(keyOrUrl: string): Promise<boolean> {
    return await this.fileTemporaryUploadService.isTemporaryFile(keyOrUrl);
  }

  /**
   * Stages the input and validates the temporary object before the caller locks its File.
   * @param source - Signed temporary URL, external URL, or server-side upload.
   * @param inTransaction - Only already-staged URLs can be promoted in an owner transaction.
   * @param destination - Stable identity of an already accepted import.
   * @param destination.id - File ID used in the permanent key.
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

    return await this.fileStorageClientService.runWithTimeout(
      uploadOptions?.signal,
      uploadOptions?.timeout,
      async (abortSignal, timeoutMs) => {
        const deadline = Date.now() + timeoutMs;
        let stagedUrl: string | undefined;
        let staged: string | MatchedTemporarySource | undefined;
        if ("url" in source) {
          staged =
            await this.fileTemporaryUploadService.matchTemporaryResourceUrl(
              source.url,
              abortSignal,
            );
        }
        if (!staged) {
          if (inTransaction) {
            throw new BadRequestException(
              "Stage the file before opening a database transaction",
            );
          }
          if ("url" in source) {
            const temporary =
              await this.fileTemporaryUploadService.stageExternalFile(
                source.url,
                abortSignal,
                deadline,
                destination !== undefined,
              );
            staged = temporary.key;
            stagedUrl = temporary.url;
          } else {
            staged = await this.fileTemporaryUploadService.stageFile(
              source.data,
              source.options,
              abortSignal,
            );
          }
        }
        const upload = await this.filePromotionService.prepareTemporaryCopy(
          staged,
          {
            abortSignal,
            callerSignal: uploadOptions?.signal,
            deadline,
            explicitExtension,
            target: destination,
          },
        );
        return { ...upload, ...(stagedUrl && { stagedUrl }) };
      },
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
    return await this.fileStorageClientService.presignGetObject(key, options);
  }
}
