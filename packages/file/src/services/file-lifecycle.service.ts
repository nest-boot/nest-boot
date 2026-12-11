import { basename } from "node:path";

import { EntityManager, type FilterQuery, LockMode } from "@mikro-orm/core";
import type { AuthAbility } from "@nest-boot/auth";
import {
  BadRequestException,
  Injectable,
  Logger,
  type Type,
} from "@nestjs/common";
import { UnrecoverableError } from "bullmq";

import { File } from "../entities/file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";
import type { PreparedFileUpload } from "../interfaces/prepared-file-upload.interface.js";
import type { FileObject } from "../objects/file.object.js";
import { FileQueue } from "../queues/file.queue.js";
import { FileRepository } from "../repositories/file.repository.js";
import type { FileUploadSource } from "../types/file-upload-source.type.js";
import { FileStorageService } from "./file-storage.service.js";

const filters = { activeFile: false };

/** Publishes staged files, recovers queued imports and purges discarded objects. */
@Injectable()
export class FileLifecycleService {
  constructor(
    private readonly em: EntityManager,
    private readonly fileRepository: FileRepository,
    private readonly fileStorageService: FileStorageService,
    private readonly fileQueue: FileQueue,
  ) {}

  /**
   * Stages the source, reserves its key and publishes the file before returning.
   * @param em - An existing transaction can promote an already-staged URL.
   * @param file - New file with its owning user or workspace set.
   * @param source - Server data or a URL to import.
   * @param authorizeCreate - Checks the inspected file before reserving its key.
   * @returns The ready file with its permanent storage key.
   */
  async createReadyFile(
    em: EntityManager,
    file: File,
    source: FileUploadSource,
    authorizeCreate?: (file: File) => void,
  ): Promise<File & { storageKey: string }> {
    if (Boolean(file.user) === Boolean(file.workspace)) {
      throw new TypeError(
        "Exactly one user or workspace owner is required to create a file",
      );
    }
    const upload = await this.fileStorageService.prepareUpload(
      source,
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
        await this.fileRepository.withManager(pending).insert(file);
      },
      { propagation: "requires_new", clear: true },
    );
    const publishPending = async (tx: EntityManager) => {
      const pending = await this.fileRepository.withManager(tx).findOneOrFail(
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

  async submitImport<TView extends FileObject>(
    em: EntityManager,
    file: File,
    url: string,
    ability: AuthAbility,
    subjectType: Type<TView>,
    toView: (file: File) => TView,
  ): Promise<File> {
    if (Boolean(file.user) === Boolean(file.workspace)) {
      throw new TypeError(
        "Exactly one user or workspace owner is required to create a file",
      );
    }
    file.createdAt = new Date();
    let originalSource = url;
    // Conditional grants must be checked against inspected bytes in the caller's authorization context.
    if (!ability.canUnrestricted("create", subjectType)) {
      const upload = await this.fileStorageService.prepareUpload(
        { url },
        false,
        { id: file.id, date: file.createdAt },
      );
      this.assignMetadata(file, upload);
      file.status = FileStatus.READY;
      ability.authorize("create", toView(file));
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

  async processImport(id: string, lastAttempt: boolean): Promise<void> {
    const em = this.em.fork();
    const importable = this.importableCriteria(em);
    if (!importable) {
      return;
    }
    const where: FilterQuery<File> = { $and: [{ id }, importable] };
    const claimed = await this.fileRepository
      .withManager(em)
      .nativeUpdate(where, { status: FileStatus.PROCESSING }, { filters });
    if (!claimed) {
      return;
    }
    try {
      const file = await this.fileRepository
        .withManager(em)
        .findOne(where, { filters, refresh: true });
      if (!file?.originalSource) {
        return;
      }
      const upload = await this.fileStorageService.prepareUpload(
        { url: file.originalSource },
        false,
        { id, date: file.createdAt },
      );
      // Reserve a single immutable destination before attempting an S3 write.
      const reserved = await em.transactional(
        async (tx) => {
          const record = await this.fileRepository
            .withManager(tx)
            .findOne(where, {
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
          const record = await this.fileRepository
            .withManager(tx)
            .findOne(where, {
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
      const failed = await this.fileRepository
        .withManager(em)
        .nativeUpdate(
          where,
          { status: FileStatus.FAILED, originalSource: null },
          { filters },
        );
      if (failed) {
        throw new UnrecoverableError("File import failed");
      }
    }
  }

  async reconcileImports(em: EntityManager = this.em): Promise<void> {
    const importable = this.importableCriteria(em);
    if (!importable) {
      return;
    }
    const cutoff = new Date(Date.now() - 60_000);
    let cursor: string | undefined;
    for (;;) {
      const files: Pick<File, "id">[] = await this.fileRepository
        .withManager(em)
        .find(
          {
            $and: [
              importable,
              {
                updatedAt: { $lt: cutoff },
                ...(cursor && { id: { $gt: cursor } }),
              },
            ],
          },
          { fields: ["id"], filters, orderBy: { id: "asc" }, limit: 100 },
        );
      for (const { id } of files) {
        const job = await this.fileQueue.enqueue(id);
        if ((await job.getState()) === "failed") {
          await this.fileRepository
            .withManager(em)
            .nativeUpdate(
              { $and: [{ id }, importable] },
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
   * @param em - Manager for the retention run.
   */
  async purgeDeletedFiles(em: EntityManager = this.em): Promise<void> {
    const scopes = this.resolveScopes(em);
    if (!scopes) {
      return;
    }
    const where = File.purgeCriteria(new Date(Date.now() - 86_400_000), scopes);
    const files = await this.fileRepository.withManager(em).find(where, {
      fields: ["id"],
      filters,
    });
    const failures: unknown[] = [];
    for (const { id } of files) {
      try {
        await em.transactional(
          async (em) => {
            const file = await this.fileRepository.withManager(em).findOne(
              { $and: [{ id }, where] },
              {
                filters,
                lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
              },
            );
            if (file) {
              if (file.storageKey) {
                await this.fileStorageService.deleteObject(file.storageKey);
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

  private resolveScopes(
    em: EntityManager,
  ): { user: boolean; workspace: boolean } | null {
    const metadata = em.getMetadata();
    if (!metadata.has(File)) {
      return null;
    }
    const file = metadata.get(File);
    const user = "user" in file.properties;
    const workspace = "workspace" in file.properties;
    return user || workspace ? { user, workspace } : null;
  }

  private importableCriteria(em: EntityManager): FilterQuery<File> | null {
    const scopes = this.resolveScopes(em);
    if (!scopes) {
      return null;
    }
    const ownerCondition: FilterQuery<File> =
      scopes.user && scopes.workspace
        ? { $or: [{ user: { $ne: null } }, { workspace: { $ne: null } }] }
        : scopes.user
          ? { user: { $ne: null } }
          : { workspace: { $ne: null } };
    return {
      ...ownerCondition,
      originalSource: { $ne: null },
      status: { $in: [FileStatus.PENDING, FileStatus.PROCESSING] },
    };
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
