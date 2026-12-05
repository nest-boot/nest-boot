import { basename } from "node:path";

import {
  EntityManager,
  type FilterQuery,
  LockMode,
  ref,
  wrap,
} from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import {
  ApiKey,
  authorize,
  getAuthAbility,
  PostAuthorize,
  PreAuthorize,
  User,
  Workspace,
  WorkspaceMember,
} from "@nest-boot/auth";
import type { IdOrEntity } from "@nest-boot/database";
import {
  ConnectionManager,
  type ConnectionResult,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";

import { FileStatus } from "../enums/file-status.enum.js";
import type { FileListOptions } from "../interfaces/file-list-options.interface.js";
import type { UploadFileInput } from "../interfaces/upload-file-input.interface.js";
import type { CreateFileInput } from "../workspace/dtos/create-file.input.js";
import { FileConnection } from "../workspace/dtos/file.connection.js";
import type { UpdateFileInput } from "../workspace/dtos/update-file.input.js";
import type { WorkspaceFileConnectionArgs } from "../workspace/dtos/workspace-file-connection.args.js";
import { File } from "../workspace/entities/file.entity.js";
import { FileReference } from "../workspace/entities/file-reference.entity.js";
import { filenameSchema } from "../workspace/schemas/filename.schema.js";
import { requireWorkspace } from "../workspace/utils/require-workspace.util.js";
import { FileLifecycleService } from "./file-lifecycle.service.js";
import { FileLinkService } from "./file-link.service.js";
import { FileStorageService } from "./file-storage.service.js";

@Injectable()
export class FileService {
  constructor(
    private readonly fileLinkService: FileLinkService,
    private readonly fileLifecycleService: FileLifecycleService,
    private readonly fileStorageService: FileStorageService,
    private readonly em: EntityManager,
  ) {}

  async uploadFile(workspace: IdOrEntity<Workspace>, input: UploadFileInput) {
    const { filename, data, ...options } = input;
    const parsed = filenameSchema.safeParse(filename);
    if (!parsed.success) {
      throw new BadRequestException("Invalid filename");
    }
    const file = this.newFile(workspace);
    file.filename = parsed.data;
    return await this.fileLifecycleService.createReadyFile(
      this.em.fork(),
      file,
      { data, options },
    );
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

  @PreAuthorize("read", File)
  async listFiles(
    args: WorkspaceFileConnectionArgs,
    where: FilterQuery<File> = {},
    { owner, lockMode }: FileListOptions = {},
  ): Promise<ConnectionResult<File>> {
    const { used, ...connectionArgs } = args;
    if (owner) {
      authorize("read", owner);
    }
    const manager = this.authenticatedEm as SqlEntityManager;
    const references = owner
      ? manager
          .createQueryBuilder(FileReference)
          .select("file")
          .where({
            ownerType: wrap(owner, true).__meta.tableName,
            ownerId: owner.id,
          })
          .toRaw()
      : undefined;
    const page = await new ConnectionManager(manager).find(
      FileConnection,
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
            where,
            {
              ...(used == null ? {} : { isUsed: used }),
              ...(references && { id: { $in: references } }),
            },
          ],
        },
      },
    );
    for (const { node } of page.edges) {
      authorize("read", node);
    }
    return page;
  }

  @PreAuthorize("read", File)
  @PostAuthorize("read")
  async getFile(fileIdOrEntity: IdOrEntity<File>): Promise<File | null> {
    const where = this.fileWhere(fileIdOrEntity);
    return await this.authenticatedEm.findOne(File, where, {
      filters: { activeFile: false },
      refresh: true,
    });
  }

  async signFileUrl(fileIdOrEntity: IdOrEntity<File>): Promise<string | null> {
    const file = await this.getFile(fileIdOrEntity);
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

  importFile(
    input: CreateFileInput,
    options?: { background?: false },
  ): Promise<File & { storageKey: string }>;
  importFile(
    input: CreateFileInput,
    options: { background?: boolean },
  ): Promise<File>;
  @PreAuthorize("create", File)
  async importFile(
    input: CreateFileInput,
    options: { background?: boolean } = {},
  ) {
    const ability = getAuthAbility();
    const workspace = requireWorkspace(
      (RequestContext.isActive() ? RequestContext.get(Workspace) : undefined) ??
        null,
    );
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
    const file = this.newFile(workspace);
    file.alt = input.alt ?? null;
    const name =
      input.filename ?? (filename.success ? filename.data : undefined);
    if (name !== undefined) {
      file.filename = name;
    }
    if (options.background === true) {
      file.filename ??= file.id;
      return await this.fileLifecycleService.submitImport(
        em,
        file,
        input.originalSource,
        ability,
      );
    }
    return await this.fileLifecycleService.createReadyFile(
      em.fork(),
      file,
      { url: input.originalSource },
      (inspected) => {
        ability.authorize("create", inspected);
      },
    );
  }

  @PreAuthorize("update", File)
  async updateFile(
    fileIdOrEntity: IdOrEntity<File>,
    input: UpdateFileInput,
  ): Promise<File> {
    return await this.authenticatedEm.transactional(
      async (em) => {
        const file = await this.lockFileForWrite(em, fileIdOrEntity, "update");
        return em.assign(
          file,
          {
            filename: input.filename,
            alt: input.alt,
            lastModifiedAt: new Date(),
            lastModifiedBy: this.auditActor,
          },
          { ignoreUndefined: true },
        );
      },
      { clear: true },
    );
  }

  @PreAuthorize("delete", File)
  async deleteFile(fileIdOrEntity: IdOrEntity<File>): Promise<string> {
    return await this.authenticatedEm.transactional(
      async (em) => {
        const file = await this.lockFileForWrite(em, fileIdOrEntity, "delete");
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

  private newFile(workspace: IdOrEntity<Workspace>): File {
    const file = new File();
    file.workspace = ref(
      Workspace,
      typeof workspace === "string" ? workspace : workspace.id,
    );
    file.createdBy = this.auditActor;
    file.lastModifiedAt = new Date();
    file.lastModifiedBy = file.createdBy;
    return file;
  }

  private get auditActor() {
    const member = RequestContext.isActive()
      ? RequestContext.get(WorkspaceMember)
      : undefined;
    return member ? ref(member) : null;
  }

  private fileWhere(fileIdOrEntity: IdOrEntity<File>) {
    return {
      id:
        typeof fileIdOrEntity === "string" ? fileIdOrEntity : fileIdOrEntity.id,
      status: { $ne: FileStatus.DELETING },
    };
  }

  private async lockFileForWrite(
    em: EntityManager,
    fileIdOrEntity: IdOrEntity<File>,
    action: "update" | "delete",
  ) {
    const file = await em.findOne(File, this.fileWhere(fileIdOrEntity), {
      filters: { activeFile: action === "update" },
      lockMode: LockMode.PESSIMISTIC_WRITE,
    });
    if (!file) {
      throw new NotFoundException("File not found");
    }
    authorize(action, file);
    return file;
  }
}
