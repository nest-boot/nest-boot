import { basename } from "node:path";

import { EntityManager, type FilterQuery, LockMode } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { ApiKey, authorize, getAuthAbility, User } from "@nest-boot/auth";
import { type IdOrEntity, nullOnInvalidId } from "@nest-boot/database";
import {
  type ConnectionArgsInterface,
  type ConnectionInterface,
  ConnectionManager,
  type ConnectionResult,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  type Type,
  UnauthorizedException,
} from "@nestjs/common";

import { File } from "../entities/file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";
import type { BaseCreateFileInput } from "../inputs/base-create-file.input.js";
import type { BaseFileFieldsInput } from "../inputs/base-file-fields.input.js";
import type { FileListOptions } from "../interfaces/file-list-options.interface.js";
import type { UploadFileInput } from "../interfaces/upload-file-input.interface.js";
import { FileRepository } from "../repositories/file.repository.js";
import { filenameSchema } from "../schemas/filename.schema.js";
import type { ScopedFileWhere } from "../types/scoped-file-where.type.js";
import { FileLifecycleService } from "./file-lifecycle.service.js";
import { FileLinkService } from "./file-link.service.js";
import { FileStorageService } from "./file-storage.service.js";

interface ScopedFileConfig<TFile extends File> {
  subjectType: Type<TFile>;
  scopeWhere: FilterQuery<File>;
}

/**
 * Converts a rejected key literal into the same client error as a non-string ID.
 * @param error - Error from a scoped file lookup.
 * @throws {BadRequestException} The database cannot represent the supplied ID.
 */
function invalidFileId(error: unknown): never {
  nullOnInvalidId(error);
  throw new BadRequestException("Invalid file ID");
}

@Injectable()
export class FileService {
  constructor(
    private readonly fileRepository: FileRepository,
    private readonly fileLinkService: FileLinkService,
    private readonly fileLifecycleService: FileLifecycleService,
    private readonly fileStorageService: FileStorageService,
    private readonly em: EntityManager,
  ) {}

  createDraft<TFile extends File>(type: Type<TFile>): TFile {
    return this.fileRepository.createDraft(type);
  }

  getFileUrl(key: string): string {
    return this.fileLinkService.getFileDownloadUrl(key);
  }

  parseFileUrl(url: string): string | undefined {
    return this.fileLinkService.parseFileDownloadUrl(url);
  }

  get missingFileUrl(): string {
    return this.fileLinkService.missingFileDownloadUrl;
  }

  isTemporaryFile(keyOrUrl: string): Promise<boolean> {
    return this.fileStorageService.isTemporaryFile(keyOrUrl);
  }

  async uploadScopedFile<TFile extends File>(
    file: File,
    input: UploadFileInput,
    subjectType: Type<TFile>,
  ): Promise<TFile & { storageKey: string }> {
    const { filename, data, ...options } = input;
    const parsed = filenameSchema.safeParse(filename);
    if (!parsed.success) {
      throw new BadRequestException("Invalid filename");
    }
    file.filename = parsed.data;
    const ready = await this.fileLifecycleService.createReadyFile(
      this.em.fork(),
      file,
      { data, options },
    );
    return this.requireFileType(ready, subjectType);
  }

  async listScopedFiles<TFile extends File>(
    config: {
      subjectType: Type<TFile>;
      scopeWhere: ScopedFileWhere<NoInfer<TFile>>;
      connection: Type<ConnectionInterface<NoInfer<TFile>>>;
    },
    args: ConnectionArgsInterface<NoInfer<TFile>> & { used?: boolean },
    where: ScopedFileWhere<NoInfer<TFile>> = {},
    { lockMode }: FileListOptions = {},
  ): Promise<ConnectionResult<TFile>> {
    const { used, ...connectionArgs } = args;
    const manager = this.requireAuthenticatedManager() as SqlEntityManager;
    const page = await new ConnectionManager(manager).find(
      config.connection,
      {
        ...connectionArgs,
        orderBy: args.orderBy ?? {
          field: "createdAt",
          direction: OrderDirection.DESC,
        },
      },
      {
        lockMode,
        where: {
          $and: [
            config.scopeWhere,
            where,
            ...(used != null ? [{ isUsed: used }] : []),
          ],
        },
      },
    );
    for (const { node } of page.edges) {
      authorize("read", this.requireFileType(node, config.subjectType));
    }
    return page;
  }

  async getScopedFile<TFile extends File>(
    config: ScopedFileConfig<TFile>,
    fileIdOrEntity: IdOrEntity<File>,
  ): Promise<TFile | null> {
    const where: FilterQuery<File> = {
      $and: [this.fileWhere(fileIdOrEntity), config.scopeWhere],
    };
    this.requireAuthenticatedManager();
    const file = await this.fileRepository
      .findOne(where, {
        filters: { activeFile: false },
        refresh: true,
      })
      .catch(invalidFileId);
    return file instanceof config.subjectType ? file : null;
  }

  async signScopedFileUrl(file: File | null): Promise<string | null>;
  async signScopedFileUrl(
    fileIdOrEntity: IdOrEntity<File>,
    subjectType: Type<File>,
  ): Promise<string | null>;
  async signScopedFileUrl(
    fileIdOrEntity: IdOrEntity<File> | null,
    subjectType?: Type<File>,
  ): Promise<string | null> {
    if (fileIdOrEntity === null) {
      return null;
    }
    this.requireAuthenticatedManager();
    // Sign persisted metadata without refreshing a caller's in-progress edits.
    const file = await this.fileRepository
      .load(this.fileId(fileIdOrEntity), { disableIdentityMap: true })
      .catch(invalidFileId);
    if (!file || (subjectType && !(file instanceof subjectType))) {
      return null;
    }
    authorize("read", file);
    if (file.status !== FileStatus.READY || !file.storageKey) {
      return null;
    }
    const apiKey = RequestContext.isActive()
      ? RequestContext.get(ApiKey)
      : undefined;
    const user = RequestContext.isActive()
      ? RequestContext.get(User)
      : undefined;
    const subject = apiKey ? `api-key:${apiKey.id}` : user && `user:${user.id}`;
    if (!subject) {
      throw new UnauthorizedException();
    }
    const url = await this.fileLinkService.createFileDownloadUrl(
      file.storageKey,
      {
        subject,
        mimeType: file.mimeType,
      },
    );
    return `${url}#file=${encodeURIComponent(file.id)}`;
  }

  async importScopedFile<TFile extends File>(
    config: {
      createFile: () => TFile;
      subjectType: Type<TFile>;
    },
    input: BaseCreateFileInput,
    options?: { background?: false },
  ): Promise<TFile & { storageKey: string }>;

  async importScopedFile<TFile extends File>(
    config: {
      createFile: () => TFile;
      subjectType: Type<TFile>;
    },
    input: BaseCreateFileInput,
    options: { background?: boolean },
  ): Promise<TFile>;

  async importScopedFile<TFile extends File>(
    config: {
      createFile: () => TFile;
      subjectType: Type<TFile>;
    },
    input: BaseCreateFileInput,
    options: { background?: boolean } = {},
  ): Promise<TFile> {
    const ability = getAuthAbility();
    const file = config.createFile();
    const em = this.requireAuthenticatedManager();

    const sourceName = basename(
      URL.parse(input.originalSource)?.pathname ?? "",
    );
    let filename = filenameSchema.safeParse(sourceName);
    try {
      filename = filenameSchema.safeParse(decodeURIComponent(sourceName));
    } catch {
      // Keep the original path segment when it has invalid percent encoding.
    }
    file.alt = input.alt ?? null;
    const name =
      input.filename ?? (filename.success ? filename.data : undefined);
    if (name !== undefined) {
      file.filename = name;
    }
    if (options.background === true) {
      file.filename ??= file.id;
      const submitted = await this.fileLifecycleService.submitImport(
        em,
        file,
        input.originalSource,
        ability,
        config.subjectType,
      );
      return submitted;
    }
    const ready = await this.fileLifecycleService.createReadyFile(
      em.fork(),
      file,
      { url: input.originalSource },
      (inspected) => {
        ability.authorize("create", inspected);
      },
    );
    return this.requireFileType(ready, config.subjectType);
  }

  async updateScopedFile<TFile extends File>(
    config: ScopedFileConfig<TFile> & { applyAudit?: (file: File) => void },
    fileIdOrEntity: IdOrEntity<File>,
    input: BaseFileFieldsInput,
  ): Promise<TFile> {
    const updated = await this.requireAuthenticatedManager().transactional(
      async () => {
        const file = await this.lockFileForWrite(
          config,
          fileIdOrEntity,
          "update",
        );
        if (input.filename !== undefined) {
          file.filename = input.filename;
        }
        if (input.alt !== undefined) {
          file.alt = input.alt;
        }
        file.lastModifiedAt = new Date();
        config.applyAudit?.(file);
        return file;
      },
      { clear: true },
    );
    return updated;
  }

  async deleteScopedFile<TFile extends File>(
    config: ScopedFileConfig<TFile>,
    fileIdOrEntity: IdOrEntity<File>,
  ): Promise<string> {
    return await this.requireAuthenticatedManager().transactional(
      async () => {
        const file = await this.lockFileForWrite(
          config,
          fileIdOrEntity,
          "delete",
        );
        file.status = FileStatus.DELETING;
        file.originalSource = null;
        return file.id;
      },
      { clear: true },
    );
  }

  private requireFileType<TFile extends File, TRecord extends File>(
    file: TRecord,
    type: Type<TFile>,
  ): TRecord & TFile {
    if (!(file instanceof type)) {
      throw new TypeError("Unexpected file subtype");
    }
    return file;
  }

  private requireAuthenticatedManager(): EntityManager {
    if (this.em.getSessionContext()?.role !== "authenticated") {
      throw new UnauthorizedException();
    }
    return this.em;
  }

  private fileId(fileIdOrEntity: IdOrEntity<File>) {
    const id =
      typeof fileIdOrEntity === "string" ? fileIdOrEntity : fileIdOrEntity.id;
    if (typeof id !== "string") {
      throw new BadRequestException("Invalid file ID");
    }
    return id;
  }

  private fileWhere(fileIdOrEntity: IdOrEntity<File>) {
    return {
      id: this.fileId(fileIdOrEntity),
      status: { $ne: FileStatus.DELETING },
    };
  }

  private async lockFileForWrite<TFile extends File>(
    config: ScopedFileConfig<TFile>,
    fileIdOrEntity: IdOrEntity<File>,
    action: "update" | "delete",
  ) {
    const file = await this.fileRepository
      .findOne(
        { $and: [this.fileWhere(fileIdOrEntity), config.scopeWhere] },
        {
          filters: { activeFile: action === "update" },
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      )
      .catch(invalidFileId);
    if (!(file instanceof config.subjectType)) {
      throw new NotFoundException("File not found");
    }
    authorize(action, file);
    return file;
  }
}
