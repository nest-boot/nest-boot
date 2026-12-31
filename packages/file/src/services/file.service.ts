import { basename } from "node:path";

import {
  EntityManager,
  type FilterQuery,
  LockMode,
  type ObjectQuery,
} from "@mikro-orm/core";
import { ApiKey, authorize, getAuthAbility, User } from "@nest-boot/auth";
import type { IdOrEntity } from "@nest-boot/database";
import {
  type ConnectionArgsInterface,
  type ConnectionResult,
  type GeneratedConnection,
  OrderDirection,
  type OrderInterface,
} from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  type Type,
  UnauthorizedException,
} from "@nestjs/common";
import { z } from "zod";

import { File } from "../entities/file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";
import type { BaseFileCreateInput } from "../inputs/base-file-create.input.js";
import type { BaseFileFieldsInput } from "../inputs/base-file-fields.input.js";
import type { FileDownloadUrlOptions } from "../interfaces/file-download-url-options.interface.js";
import type { FileListOptions } from "../interfaces/file-list-options.interface.js";
import type { UploadFileInput } from "../interfaces/upload-file-input.interface.js";
import { FileRepository } from "../repositories/file.repository.js";
import { filenameSchema } from "../schemas/filename.schema.js";
import { FileLifecycleService } from "./file-lifecycle.service.js";
import { FileLinkService } from "./file-link.service.js";
import { FileStorageService } from "./file-storage.service.js";

interface ScopedFileConfig<TFile extends File> {
  subjectType: Type<TFile>;
  scopeWhere: ObjectQuery<TFile>;
  repository?: Pick<FileRepository, "findOne">;
}

const fileIdSchema = z.uuid();

@Injectable()
export class FileService {
  constructor(
    private readonly fileRepository: FileRepository,
    private readonly fileLinkService: FileLinkService,
    private readonly fileLifecycleService: FileLifecycleService,
    private readonly fileStorageService: FileStorageService,
    private readonly em: EntityManager,
  ) {}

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

  /**
   * Uploads temporary data without creating a File. Configure bucket expiry for tmp/.
   * @param input - Server upload with a display name, content type and data.
   * @returns Generated storage-relative key for signing.
   */
  async uploadTemporaryFile(input: UploadFileInput): Promise<string> {
    const { filename, ...upload } = input;
    if (!filenameSchema.safeParse(filename).success) {
      throw new BadRequestException("Invalid filename");
    }
    return await this.fileStorageService.uploadTemporaryFile(upload);
  }

  /**
   * Signs a trusted temporary key after the caller has authorized access.
   * @param key - Key returned by uploadTemporaryFile, never unchecked client input.
   * @param options - Optional lifetime in seconds and trusted preview MIME type.
   * @returns Application download link with a bearer token.
   */
  async signTemporaryFileUrl(
    key: string,
    options: Omit<FileDownloadUrlOptions, "subject"> = {},
  ): Promise<string> {
    return await this.fileLinkService.createTemporaryFileDownloadUrl(
      key,
      options,
    );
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
    config: ScopedFileConfig<TFile> & {
      connection: GeneratedConnection<TFile>;
    },
    args: ConnectionArgsInterface<TFile>,
    where: ObjectQuery<TFile> = {},
    { lockMode }: FileListOptions = {},
  ): Promise<ConnectionResult<TFile>> {
    this.requireAuthenticatedManager();
    const page = await config.connection.find(
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: "createdAt" as OrderInterface<TFile>["field"],
          direction: OrderDirection.DESC,
        },
      },
      {
        lockMode,
        where: {
          $and: [config.scopeWhere, { status: FileStatus.READY }, where],
        } as ObjectQuery<TFile>,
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
    this.requireAuthenticatedManager();
    const where: FilterQuery<File> = {
      $and: [this.fileWhere(fileIdOrEntity), config.scopeWhere],
    };
    const repository = config.repository ?? this.fileRepository;
    const file = await repository.findOne(where, {
      refresh: true,
    });
    return file instanceof config.subjectType ? file : null;
  }

  async isFileUsed(file: File): Promise<boolean> {
    this.requireAuthenticatedManager();
    authorize("read", file);
    return await this.fileRepository.loadUsed(file.id);
  }

  async signScopedFileUrl(
    fileIdOrEntity: IdOrEntity<File>,
    subjectType: Type<File>,
  ): Promise<string | null> {
    this.requireAuthenticatedManager();
    // Sign persisted metadata without refreshing a caller's in-progress edits.
    const file = await this.fileRepository.load(this.fileId(fileIdOrEntity), {
      disableIdentityMap: true,
    });
    if (
      !(file instanceof subjectType) ||
      file.status !== FileStatus.READY ||
      !file.storageKey
    ) {
      return null;
    }
    authorize("read", file);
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
    return `${url}#file=${file.id}`;
  }

  async importScopedFile<TFile extends File>(
    config: {
      createFile: () => TFile;
      subjectType: Type<TFile>;
    },
    input: BaseFileCreateInput,
    options?: { background?: false },
  ): Promise<TFile & { storageKey: string }>;

  async importScopedFile<TFile extends File>(
    config: {
      createFile: () => TFile;
      subjectType: Type<TFile>;
    },
    input: BaseFileCreateInput,
    options: { background?: boolean },
  ): Promise<TFile>;

  async importScopedFile<TFile extends File>(
    config: {
      createFile: () => TFile;
      subjectType: Type<TFile>;
    },
    input: BaseFileCreateInput,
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
    const em = this.requireAuthenticatedManager();
    const where = { id: this.fileId(fileIdOrEntity), status: FileStatus.READY };
    return await em.transactional(
      async () => {
        const file = await this.lockFileForWrite(config, where, "update");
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
  }

  async deleteScopedFile<TFile extends File>(
    config: ScopedFileConfig<TFile>,
    fileIdOrEntity: IdOrEntity<File>,
  ): Promise<string> {
    const em = this.requireAuthenticatedManager();
    const where = this.fileWhere(fileIdOrEntity);
    return await em.transactional(
      async () => {
        const file = await this.lockFileForWrite(config, where, "delete");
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
    const parsed = fileIdSchema.safeParse(
      typeof fileIdOrEntity === "string" ? fileIdOrEntity : fileIdOrEntity?.id,
    );
    if (!parsed.success) {
      throw new BadRequestException("Invalid file ID");
    }
    return parsed.data.toLowerCase();
  }

  private fileWhere(fileIdOrEntity: IdOrEntity<File>) {
    return {
      id: this.fileId(fileIdOrEntity),
      status: { $ne: FileStatus.DELETING },
    };
  }

  private async lockFileForWrite<TFile extends File>(
    config: ScopedFileConfig<TFile>,
    fileWhere: FilterQuery<File>,
    action: "update" | "delete",
  ) {
    const repository = config.repository ?? this.fileRepository;
    const file = await repository.findOne(
      { $and: [fileWhere, config.scopeWhere] },
      {
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );
    if (!(file instanceof config.subjectType)) {
      throw new NotFoundException("File not found");
    }
    authorize(action, file);
    return file;
  }
}
