import { basename } from "node:path";

import { EntityManager, type FilterQuery, LockMode } from "@mikro-orm/core";
import type { AuthAbility } from "@nest-boot/auth";
import { onFullTextCreate } from "@nest-boot/database";
import { UnrecoverableError } from "@nest-boot/queue";
import {
  BadRequestException,
  Injectable,
  Logger,
  type Type,
} from "@nestjs/common";

import { File } from "../entities/file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";
import type { PreparedFileUpload } from "../interfaces/prepared-file-upload.interface.js";
import { ImportFileJob } from "../jobs/import-file.job.js";
import { FileRepository } from "../repositories/file.repository.js";
import type { FileUploadSource } from "../types/file-upload-source.type.js";
import { FileStorageService } from "./file-storage.service.js";

const filters = { activeFile: false };
const buildSearchableText = onFullTextCreate<File>("filename");

/** Publishes staged files, recovers queued imports and purges discarded objects. */
@Injectable()
export class FileLifecycleService {
  constructor(
    private readonly em: EntityManager,
    private readonly fileRepository: FileRepository,
    private readonly fileStorageService: FileStorageService,
    private readonly importFileJob: ImportFileJob,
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
      { id: file.id, date: new Date() },
    );
    file.filename ??= basename(upload.key);
    this.assignMetadata(file, upload);
    if (authorizeCreate) {
      file.status = FileStatus.READY;
      authorizeCreate(file);
    }
    await this.insertPendingFile(em, file);
    // The lock and the READY transition belong to the same transaction.
    return await em.transactional(
      async () => {
        const pending = await this.fileRepository.findOneOrFail(
          { id: file.id, status: FileStatus.PENDING },
          { filters, lockMode: LockMode.PESSIMISTIC_WRITE },
        );
        return await this.publish(pending, upload);
      },
      { clear: true },
    );
  }

  async submitImport<TFile extends File>(
    em: EntityManager,
    file: TFile,
    url: string,
    ability: AuthAbility,
    subjectType: Type<TFile>,
  ): Promise<TFile> {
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
      ability.authorize("create", file);
      originalSource = upload.stagedUrl ?? url;
    }
    file.originalSource = originalSource;
    await this.insertPendingFile(em, file);
    // The row is the durable intent. Redis availability must not hold the request open.
    void this.importFileJob.enqueue(file.id).catch(() => {
      Logger.warn(
        "File dispatch deferred until reconciliation",
        FileLifecycleService.name,
      );
    });
    return file;
  }

  async processImport(id: string, lastAttempt: boolean): Promise<void> {
    const importable = this.importableCriteria();
    if (!importable) {
      return;
    }
    const where: FilterQuery<File> = { $and: [{ id }, importable] };
    const claimed = await this.fileRepository.nativeUpdate(
      where,
      { status: FileStatus.PROCESSING },
      { filters },
    );
    if (!claimed) {
      return;
    }
    try {
      const file = await this.fileRepository.findOne(where, {
        filters,
        refresh: true,
      });
      if (!file?.originalSource) {
        return;
      }
      const upload = await this.fileStorageService.prepareUpload(
        { url: file.originalSource },
        false,
        { id, date: file.createdAt },
      );
      // Reserve a single immutable destination before attempting an S3 write.
      const reserved = await this.em.transactional(
        async () => {
          const record = await this.fileRepository.findOne(where, {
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
      await this.em.transactional(
        async () => {
          const record = await this.fileRepository.findOne(where, {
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
        // eslint-disable-next-line preserve-caught-error -- Storage errors may expose signed URLs in worker logs.
        throw new Error("File import attempt failed");
      }
      const failed = await this.fileRepository.nativeUpdate(
        where,
        { status: FileStatus.FAILED, originalSource: null },
        { filters },
      );
      if (failed) {
        throw new UnrecoverableError("File import failed");
      }
    }
  }

  async reconcileImports(): Promise<void> {
    const importable = this.importableCriteria();
    if (!importable) {
      return;
    }
    const cutoff = new Date(Date.now() - 60_000);
    await this.forEachFileId(
      { $and: [importable, { updatedAt: { $lt: cutoff } }] },
      async (id) => {
        const job = await this.importFileJob.enqueue(id);
        if ((await job.getState()) === "failed") {
          await this.fileRepository.nativeUpdate(
            { $and: [{ id }, importable] },
            { status: FileStatus.FAILED, originalSource: null },
            { filters },
          );
        }
      },
    );
  }

  private async forEachFileId(
    where: FilterQuery<File>,
    visit: (id: string) => Promise<void>,
  ): Promise<void> {
    await this.fileRepository.chunkById(
      where,
      { fields: ["id"], filters, limit: 100, disableIdentityMap: true },
      async (files) => {
        for (const { id } of files) {
          await visit(id);
        }
      },
    );
  }

  /**
   * Reaps deleted, orphaned and abandoned pending objects, retrying S3 failures on the next run.
   */
  async purgeDeletedFiles(): Promise<void> {
    const scopes = this.resolveScopes();
    if (!scopes) {
      return;
    }
    const where = File.purgeCriteria(new Date(Date.now() - 86_400_000), scopes);
    const failures: unknown[] = [];
    await this.forEachFileId(where, async (id) => {
      try {
        await this.em.transactional(
          async () => {
            const file = await this.fileRepository.findOne(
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
              this.em.remove(file);
            }
          },
          { clear: true },
        );
      } catch (error) {
        failures.push(error);
      }
    });
    if (failures.length) {
      throw new AggregateError(failures, "Could not clean up deleted files");
    }
  }

  private resolveScopes(): { user: boolean; workspace: boolean } | null {
    const metadata = this.em.getMetadata();
    if (!metadata.has(File)) {
      return null;
    }
    const file = metadata.get(File);
    const user = "user" in file.properties;
    const workspace = "workspace" in file.properties;
    return user || workspace ? { user, workspace } : null;
  }

  private importableCriteria(): FilterQuery<File> | null {
    const scopes = this.resolveScopes();
    if (!scopes) {
      return null;
    }
    const ownerCondition =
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

  private async insertPendingFile(
    em: EntityManager,
    file: File,
  ): Promise<void> {
    file.status = FileStatus.PENDING;
    // Insert only the file so owner edits stay in the caller's transaction.
    // Native inserts skip the searchable property's onCreate hook.
    file.searchableText = buildSearchableText(file);
    await em.transactional(() => this.fileRepository.insert(file), {
      propagation: "requires_new",
      clear: true,
    });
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
