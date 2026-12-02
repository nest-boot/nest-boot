import { basename, extname } from "node:path";

import { EntityManager, LockMode, ref, wrap } from "@mikro-orm/core";
import { Inject, Injectable, NotFoundException } from "@nestjs/common";

import type { File } from "../entities/file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";
import type { FileReferenceOwner } from "../interfaces/file-reference-owner.interface.js";
import type { StorageEntities } from "../interfaces/storage-entities.interface.js";
import type { StorageUploadFileFromUrlOptions } from "../interfaces/storage-upload-file-from-url-options.interface.js";
import { STORAGE_ENTITIES, UPLOAD_MANAGED_FILE } from "../storage.constants.js";
import { StorageService } from "./storage.service.js";

const includeInactive = { activeFile: false };

/** Persists managed files and their polymorphic references. */
@Injectable()
export class StorageFileService {
  constructor(
    private readonly storageService: StorageService,
    @Inject(STORAGE_ENTITIES) readonly entities: StorageEntities,
  ) {}

  /**
   * Promotes a source into a ready file in the caller's transaction.
   * @param em - Entity manager for the operation.
   * @param file - New registered entity with any application-specific fields set.
   * @param source - Temporary or external source URL.
   * @param options - Upload constraints and cancellation signal.
   * @returns The file to publish with the owner transaction.
   */
  async create<T extends File>(
    em: EntityManager,
    file: T,
    source: string,
    options: StorageUploadFileFromUrlOptions = {},
  ): Promise<T> {
    if (Object.getPrototypeOf(file) !== this.entities.File.prototype) {
      throw new TypeError("File must use the registered storage entity");
    }
    if (!em.isInTransaction()) {
      throw new Error("Managed file creation requires a transaction");
    }
    let pendingFile: T | undefined;
    const key = await this.storageService[UPLOAD_MANAGED_FILE](
      source,
      options,
      async (storageKey, mimeType) => {
        const name = basename(storageKey);
        const id = basename(storageKey, extname(storageKey));
        // A rollback of the owner transaction leaves a durable key for the sweeper.
        await em.transactional(
          async (pending) => {
            file.id = id;
            file.storageKey = storageKey;
            file.filename ??= name;
            file.mimeType = mimeType;
            file.size = 0;
            file.status = FileStatus.PENDING;
            await pending.insert(file);
          },
          { propagation: "requires_new", clear: true },
        );
        // Hold this lock through the object write and the owner's commit.
        pendingFile = (await em.findOneOrFail(
          this.entities.File,
          { id, status: FileStatus.PENDING },
          {
            filters: includeInactive,
            lockMode: LockMode.PESSIMISTIC_WRITE,
          },
        )) as T;
      },
    );
    const stat = await this.storageService.statFile(key);
    if (!stat || !pendingFile) {
      throw new NotFoundException("Uploaded object not found");
    }
    pendingFile.size = stat.size;
    pendingFile.status = FileStatus.READY;
    return pendingFile;
  }

  /**
   * Synchronizes all file references for an owner within its write transaction.
   * @param em - Entity manager for the operation.
   * @param owner - Resource whose references are being replaced.
   * @param fileIds - Complete set of referenced file IDs.
   */
  async replaceReferences(
    em: EntityManager,
    owner: FileReferenceOwner,
    fileIds: readonly string[],
  ): Promise<void> {
    await em.flush();
    const { File, FileReference } = this.entities;
    const ownerType = wrap(owner, true).__meta.tableName;
    const ownerId = owner.id;
    const current = await em.find(FileReference, {
      ownerType,
      ownerId,
    });
    const requested = new Set(fileIds);
    for (const reference of current) {
      if (!requested.delete(reference.file.id)) {
        em.remove(reference);
      }
    }
    for (const file of requested) {
      const reference = new FileReference();
      reference.setOwner(owner);
      reference.file = ref(em.getReference(File, file));
      em.persist(reference);
    }
  }

  /**
   * Reaps deleted, orphaned and abandoned pending objects, retrying S3 failures on the next run.
   * @param em - Entity manager for the operation.
   */
  async purgeDeletedFiles(em: EntityManager): Promise<void> {
    const { File } = this.entities;
    const where = File.purgeCriteria(new Date(Date.now() - 86_400_000));
    const files = await em.find(File, where, {
      fields: ["id"],
      filters: includeInactive,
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
                filters: includeInactive,
                lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
              },
            );
            if (file) {
              await this.storageService.deleteFile(file.storageKey);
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
}
