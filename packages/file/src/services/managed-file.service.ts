import { basename } from "node:path";

import { EntityManager, LockMode, ref, wrap } from "@mikro-orm/core";
import { Injectable } from "@nestjs/common";

import { FileStatus } from "../enums/file-status.enum.js";
import type { FileReferenceOwner } from "../interfaces/file-reference-owner.interface.js";
import type { UploadFileFromUrlOptions } from "../interfaces/upload-file-from-url-options.interface.js";
import type { UploadFileOptions } from "../interfaces/upload-file-options.interface.js";
import {
  DELETE_FILE_OBJECT,
  PREPARE_FILE_UPLOAD,
} from "../storage.constants.js";
import type { FileData } from "../types/file-data.type.js";
import { File } from "../workspace/entities/file.entity.js";
import { FileReference } from "../workspace/entities/file-reference.entity.js";
import { FileStorageService } from "./file-storage.service.js";

const includeInactive = { activeFile: false };

/** Persists managed files and their polymorphic references. */
@Injectable()
export class ManagedFileService {
  constructor(private readonly fileStorageService: FileStorageService) {}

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
    return this.create(em, file, { data, options }, options);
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
    return this.create(em, file, url, options, authorizeCreate);
  }

  private async create(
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
    file.storageKey = upload.key;
    file.filename ??= basename(upload.key);
    file.mimeType = upload.contentType;
    file.size = upload.size;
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
    const publish = async (tx: EntityManager) => {
      const pending = await tx.findOneOrFail(
        File,
        { id: file.id, status: FileStatus.PENDING },
        {
          filters: includeInactive,
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      await upload.copy();
      pending.status = FileStatus.READY;
      return Object.assign(pending, { storageKey: upload.key });
    };
    return em.isInTransaction()
      ? await publish(em)
      : await em.transactional(publish, { clear: true });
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
}
