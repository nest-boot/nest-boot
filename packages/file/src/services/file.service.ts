import { basename } from "node:path";

import {
  EntityManager,
  type FilterQuery,
  LockMode,
  wrap,
} from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { ApiKey, authorize, getAuthAbility, User } from "@nest-boot/auth";
import type { IdOrEntity } from "@nest-boot/database";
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
import type { FileObject } from "../objects/file.object.js";
import { FileRepository } from "../repositories/file.repository.js";
import { FileReferenceRepository } from "../repositories/file-reference.repository.js";
import { filenameSchema } from "../schemas/filename.schema.js";
import { FileLifecycleService } from "./file-lifecycle.service.js";
import { FileLinkService } from "./file-link.service.js";
import { FileStorageService } from "./file-storage.service.js";

interface ScopedFileConfig<TView extends FileObject> {
  subjectType: Type<TView>;
  scopeWhere: FilterQuery<File>;
  toView: (file: File) => TView;
}

@Injectable()
export class FileService {
  constructor(
    private readonly fileRepository: FileRepository,
    private readonly fileReferenceRepository: FileReferenceRepository,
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

  async uploadScopedFile<TView extends FileObject>(
    file: File,
    input: UploadFileInput,
    toView: (file: File) => TView,
  ): Promise<TView & { storageKey: string }> {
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
    return Object.assign(toView(ready), { storageKey: ready.storageKey });
  }

  async listScopedFiles<TView extends FileObject>(
    config: ScopedFileConfig<TView> & {
      connection: Type<ConnectionInterface<File>>;
    },
    args: ConnectionArgsInterface<File> & { used?: boolean },
    where: FilterQuery<File> = {},
    { owner, lockMode }: FileListOptions = {},
  ): Promise<ConnectionResult<TView>> {
    const { used, ...connectionArgs } = args;
    if (owner) {
      authorize("read", owner);
    }
    const manager = this.authenticatedEm as SqlEntityManager;
    const references = owner
      ? this.fileReferenceRepository
          .createQueryBuilder()
          .select("file")
          .where({
            ownerType: wrap(owner, true).__meta.tableName,
            ownerId: owner.id,
          })
          .toRaw()
      : undefined;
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
            {
              ...(used == null ? {} : { isUsed: used }),
              ...(references && { id: { $in: references } }),
            },
          ],
        },
      },
    );
    const edges = page.edges.map((edge) => {
      const node = config.toView(edge.node);
      authorize("read", node);
      return { cursor: edge.cursor, node };
    });
    return {
      pageInfo: page.pageInfo,
      edges,
    };
  }

  async getScopedFile<TView extends FileObject>(
    config: ScopedFileConfig<TView>,
    fileIdOrEntity: IdOrEntity<File> | TView,
  ): Promise<TView | null> {
    const where: FilterQuery<File> = {
      $and: [this.fileWhere(fileIdOrEntity), config.scopeWhere],
    };
    const file = await this.fileRepository
      .withManager(this.authenticatedEm)
      .findOne(where, {
        filters: { activeFile: false },
        refresh: true,
      });
    return file ? config.toView(file) : null;
  }

  async signScopedFileUrl(file: FileObject | null): Promise<string | null> {
    if (file?.status !== FileStatus.READY || !file.storageKey) {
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
    return `${url}#file=${file.id}`;
  }

  async importScopedFile<TView extends FileObject>(
    config: {
      createFile: () => File;
      subjectType: Type<TView>;
      toView: (file: File) => TView;
    },
    input: BaseCreateFileInput,
    options?: { background?: false },
  ): Promise<TView & { storageKey: string }>;

  async importScopedFile<TView extends FileObject>(
    config: {
      createFile: () => File;
      subjectType: Type<TView>;
      toView: (file: File) => TView;
    },
    input: BaseCreateFileInput,
    options: { background?: boolean },
  ): Promise<TView>;

  async importScopedFile<TView extends FileObject>(
    config: {
      createFile: () => File;
      subjectType: Type<TView>;
      toView: (file: File) => TView;
    },
    input: BaseCreateFileInput,
    options: { background?: boolean } = {},
  ): Promise<TView> {
    const ability = getAuthAbility();
    const file = config.createFile();
    const em = this.authenticatedEm;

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
        config.toView,
      );
      return config.toView(submitted);
    }
    const ready = await this.fileLifecycleService.createReadyFile(
      em.fork(),
      file,
      { url: input.originalSource },
      (inspected) => {
        ability.authorize("create", config.toView(inspected));
      },
    );
    return Object.assign(config.toView(ready), {
      storageKey: ready.storageKey,
    });
  }

  async updateScopedFile<TView extends FileObject>(
    config: ScopedFileConfig<TView> & { applyAudit?: (file: File) => void },
    fileIdOrEntity: IdOrEntity<File> | TView,
    input: BaseFileFieldsInput,
  ): Promise<TView> {
    const updated = await this.authenticatedEm.transactional(
      async (em) => {
        const file = await this.lockFileForWrite(
          em,
          config,
          fileIdOrEntity,
          "update",
        );
        this.fileRepository.withManager(em).assign(
          file,
          {
            filename: input.filename,
            alt: input.alt,
            lastModifiedAt: new Date(),
          },
          { ignoreUndefined: true },
        );
        config.applyAudit?.(file);
        return file;
      },
      { clear: true },
    );
    return config.toView(updated);
  }

  async deleteScopedFile<TView extends FileObject>(
    config: ScopedFileConfig<TView>,
    fileIdOrEntity: IdOrEntity<File> | TView,
  ): Promise<string> {
    return await this.authenticatedEm.transactional(
      async (em) => {
        const file = await this.lockFileForWrite(
          em,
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

  private get authenticatedEm(): EntityManager {
    if (this.em.getSessionContext()?.role !== "authenticated") {
      throw new UnauthorizedException();
    }
    return this.em;
  }

  private fileWhere(fileIdOrEntity: IdOrEntity<File> | FileObject) {
    return {
      id:
        typeof fileIdOrEntity === "string" ? fileIdOrEntity : fileIdOrEntity.id,
      status: { $ne: FileStatus.DELETING },
    };
  }

  private async lockFileForWrite<TView extends FileObject>(
    em: EntityManager,
    config: ScopedFileConfig<TView>,
    fileIdOrEntity: IdOrEntity<File> | TView,
    action: "update" | "delete",
  ) {
    const file = await this.fileRepository.withManager(em).findOne(
      { $and: [this.fileWhere(fileIdOrEntity), config.scopeWhere] },
      {
        filters: { activeFile: action === "update" },
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );
    if (!file) {
      throw new NotFoundException("File not found");
    }
    authorize(action, config.toView(file));
    return file;
  }
}
