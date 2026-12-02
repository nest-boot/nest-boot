import { EntityManager, LockMode } from "@mikro-orm/core";
import type { AuthAbility } from "@nest-boot/auth";
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { UnrecoverableError } from "bullmq";

import { FileStatus } from "../enums/file-status.enum.js";
import { FileQueue } from "../queues/file.queue.js";
import { PREPARE_FILE_UPLOAD } from "../storage.constants.js";
import { File } from "../workspace/entities/file.entity.js";
import { FileStorageService } from "./file-storage.service.js";

const importable = {
  workspace: { $ne: null },
  originalSource: { $ne: null },
  status: { $in: [FileStatus.PENDING, FileStatus.PROCESSING] },
};
const filters = { activeFile: false };

@Injectable()
export class FileImportService {
  constructor(
    private readonly fileStorageService: FileStorageService,
    private readonly fileQueue: FileQueue,
  ) {}

  async submit(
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
      file.storageKey = upload.key;
      file.mimeType = upload.contentType;
      file.size = upload.size;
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
        FileImportService.name,
      );
    });
    return file;
  }

  async process(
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
          record.storageKey = upload.key;
          record.mimeType = upload.contentType;
          record.size = upload.size;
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
          await upload.copy();
          record.status = FileStatus.READY;
          record.originalSource = null;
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

  async reconcile(em: EntityManager): Promise<void> {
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
}
