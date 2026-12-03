import { basename } from "node:path";

import { EntityManager, LockMode } from "@mikro-orm/core";
import type { AuthAbility } from "@nest-boot/auth";
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { UnrecoverableError } from "bullmq";

import { FileStatus } from "../enums/file-status.enum.js";
import type { PreparedFileUpload } from "../interfaces/prepared-file-upload.interface.js";
import type { UploadFileFromUrlOptions } from "../interfaces/upload-file-from-url-options.interface.js";
import type { UploadFileOptions } from "../interfaces/upload-file-options.interface.js";
import { FileQueue } from "../queues/file.queue.js";
import {
  DELETE_FILE_OBJECT,
  PREPARE_FILE_UPLOAD,
} from "../storage.constants.js";
import type { FileData } from "../types/file-data.type.js";
import { File } from "../workspace/entities/file.entity.js";
import { FileStorageService } from "./file-storage.service.js";

const importable = {
  workspace: { $ne: null },
  originalSource: { $ne: null },
  status: { $in: [FileStatus.PENDING, FileStatus.PROCESSING] },
};
const filters = { activeFile: false };

/** Publishes staged files, recovers queued imports and purges discarded objects. */
@Injectable()
export class FileLifecycleService {
  constructor(
    private readonly fileStorageService: FileStorageService,
    private readonly fileQueue: FileQueue,
  ) {}

  /**
   * Stages server data before opening a transaction and returns its persisted File.
   * @param em - Entity manager outside a business transaction.
   * @param file - New file with its workspace set.
   * @param data - File contents, including Node.js streams.
   * @param options - Content type and staging options.
   * @returns The ready file.
   */
  uploadFile(
    em: EntityManager,
    file: File,
    data: FileData,
    options: UploadFileOptions,
  ): Promise<File & { storageKey: string }> {
    return this.upload(em, file, { data, options }, options);
  }

  /**
   * Imports an external URL or promotes a signed temporary URL into a tracked File.
   * @param em - Entity manager. An existing transaction can promote a staged URL.
   * @param file - New file with its workspace set.
   * @param url - External source or signed temporary URL.
   * @param options - Upload constraints and cancellation signal.
   * @param authorizeCreate - Checks the resulting file before its permanent key is reserved.
   * @returns The ready file.
   */
  uploadFileFromUrl(
    em: EntityManager,
    file: File,
    url: string,
    options: UploadFileFromUrlOptions = {},
    authorizeCreate?: (file: File) => void,
  ): Promise<File & { storageKey: string }> {
    return this.upload(em, file, url, options, authorizeCreate);
  }

  private async upload(
    em: EntityManager,
    file: File,
    source: string | { data: FileData; options: UploadFileOptions },
    options: UploadFileFromUrlOptions,
    authorizeCreate?: (file: File) => void,
  ): Promise<File & { storageKey: string }> {
    if (!file.workspace) {
      throw new TypeError("A workspace is required to create a file");
    }
    const upload = await this.fileStorageService[PREPARE_FILE_UPLOAD](
      source,
      options,
      em.isInTransaction(),
    );
    file.id = upload.id;
    file.filename ??= basename(upload.key);
    this.assignMetadata(file, upload);
    if (authorizeCreate) {
      file.status = FileStatus.READY;
      authorizeCreate(file);
    }
    file.status = FileStatus.PENDING;
    // A failed copy or owner rollback leaves a committed key for the retention task.
    await em.transactional(
      async (pending) => {
        await pending.insert(file);
      },
      { propagation: "requires_new", clear: true },
    );
    const publishPending = async (tx: EntityManager) => {
      const pending = await tx.findOneOrFail(
        File,
        { id: file.id, status: FileStatus.PENDING },
        {
          filters,
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      return await this.publish(pending, upload);
    };
    return em.isInTransaction()
      ? await publishPending(em)
      : await em.transactional(publishPending, { clear: true });
  }

  async submitImport(
    em: EntityManager,
    file: File,
    url: string,
    ability: AuthAbility,
  ): Promise<File> {
    file.createdAt = new Date();
    let originalSource = url;
    // Conditional grants must be checked against inspected bytes in the caller's authorization context.
    if (!ability.canUnrestricted("create", File)) {
      const upload = await this.fileStorageService[PREPARE_FILE_UPLOAD](
        url,
        {},
        false,
        { id: file.id, date: file.createdAt },
      );
      this.assignMetadata(file, upload);
      file.status = FileStatus.READY;
      ability.authorize("create", file);
      originalSource = upload.stagedUrl ?? url;
    }
    file.status = FileStatus.PENDING;
    file.originalSource = originalSource;
    await em.transactional(
      async (tx) => {
        await tx.persist(file).flush();
      },
      { propagation: "requires_new", clear: true },
    );
    // The row is the durable intent. Redis availability must not hold the request open.
    void this.fileQueue.enqueue(file.id).catch(() => {
      Logger.warn(
        "File dispatch deferred until reconciliation",
        FileLifecycleService.name,
      );
    });
    return file;
  }

  async processImport(
    em: EntityManager,
    id: string,
    lastAttempt: boolean,
  ): Promise<void> {
    const where = { id, ...importable };
    const claimed = await em.nativeUpdate(
      File,
      where,
      { status: FileStatus.PROCESSING },
      { filters },
    );
    if (!claimed) {
      return;
    }
    try {
      const file = await em.findOne(File, where, { filters, refresh: true });
      if (!file?.originalSource) {
        return;
      }
      const upload = await this.fileStorageService[PREPARE_FILE_UPLOAD](
        file.originalSource,
        {},
        false,
        { id, date: file.createdAt },
      );
      // Reserve a single immutable destination before attempting an S3 write.
      const reserved = await em.transactional(
        async (tx) => {
          const record = await tx.findOne(File, where, {
            filters,
            lockMode: LockMode.PESSIMISTIC_WRITE,
          });
          if (!record) {
            return false;
          }
          if (
            record.storageKey &&
            (record.storageKey !== upload.key ||
              record.size !== upload.size ||
              record.mimeType !== upload.contentType)
          ) {
            throw new BadRequestException("File source changed during import");
          }
          record.originalSource = upload.stagedUrl ?? record.originalSource;
          this.assignMetadata(record, upload);
          return true;
        },
        { clear: true },
      );
      if (!reserved) {
        return;
      }
      await em.transactional(
        async (tx) => {
          const record = await tx.findOne(File, where, {
            filters,
            lockMode: LockMode.PESSIMISTIC_WRITE,
          });
          if (!record) {
            return;
          }
          await this.publish(record, upload);
        },
        { clear: true },
      );
    } catch (error) {
      if (!lastAttempt && !(error instanceof BadRequestException)) {
        throw new Error("File import attempt failed");
      }
      const failed = await em.nativeUpdate(
        File,
        where,
        { status: FileStatus.FAILED, originalSource: null },
        { filters },
      );
      if (failed) {
        throw new UnrecoverableError("File import failed");
      }
    }
  }

  async reconcileImports(em: EntityManager): Promise<void> {
    const cutoff = new Date(Date.now() - 60_000);
    let cursor: string | undefined;
    for (;;) {
      const files: Pick<File, "id">[] = await em.find(
        File,
        {
          ...importable,
          updatedAt: { $lt: cutoff },
          ...(cursor && { id: { $gt: cursor } }),
        },
        { fields: ["id"], filters, orderBy: { id: "asc" }, limit: 100 },
      );
      for (const { id } of files) {
        const job = await this.fileQueue.enqueue(id);
        if ((await job.getState()) === "failed") {
          await em.nativeUpdate(
            File,
            { id, ...importable },
            { status: FileStatus.FAILED, originalSource: null },
            { filters },
          );
        }
      }
      if (files.length < 100) {
        return;
      }
      cursor = files.at(-1)?.id;
    }
  }

  /**
   * Reaps deleted, orphaned and abandoned pending objects, retrying S3 failures on the next run.
   * @param em - Entity manager for the operation.
   */
  async purgeDeletedFiles(em: EntityManager): Promise<void> {
    const where = File.purgeCriteria(new Date(Date.now() - 86_400_000));
    const files = await em.find(File, where, {
      fields: ["id"],
      filters,
    });
    const failures: unknown[] = [];
    for (const { id } of files) {
      try {
        await em.transactional(
          async (em) => {
            const file = await em.findOne(
              File,
              { $and: [{ id }, where] },
              {
                filters,
                lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
              },
            );
            if (file) {
              if (file.storageKey) {
                await this.fileStorageService[DELETE_FILE_OBJECT](
                  file.storageKey,
                );
              }
              em.remove(file);
            }
          },
          { clear: true },
        );
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length) {
      throw new AggregateError(failures, "Could not clean up deleted files");
    }
  }

  private assignMetadata(file: File, upload: PreparedFileUpload): void {
    file.storageKey = upload.key;
    file.mimeType = upload.contentType;
    file.size = upload.size;
  }

  private async publish(
    file: File,
    upload: PreparedFileUpload,
  ): Promise<File & { storageKey: string }> {
    await upload.copy();
    file.status = FileStatus.READY;
    file.originalSource = null;
    return Object.assign(file, { storageKey: upload.key });
  }
}
