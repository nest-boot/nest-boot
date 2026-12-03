import { basename } from "node:path";

import { EntityManager, LockMode, ref, wrap } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import {
  AuthContext,
  authorize,
  getAuthAbility,
  Workspace,
} from "@nest-boot/auth";
import type { IdOrEntity } from "@nest-boot/database";
import {
  ConnectionManager,
  type ConnectionResult,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";

import { FileStatus } from "../enums/file-status.enum.js";
import type { FileReferenceOwner } from "../interfaces/file-reference-owner.interface.js";
import type { UploadFileInput } from "../interfaces/upload-file-input.interface.js";
import { getWorkspaceId } from "../utils/get-workspace-id.util.js";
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
    @Optional() private readonly em?: EntityManager,
    @Optional() private readonly authContext?: AuthContext,
  ) {}

  async uploadFile(workspace: IdOrEntity<Workspace>, input: UploadFileInput) {
    if (!this.em) {
      throw new Error("File uploads require DatabaseModule");
    }
    const { filename, data, ...options } = input;
    const parsed = filenameSchema.safeParse(filename);
    if (!parsed.success) {
      throw new BadRequestException("Invalid filename");
    }
    const file = this.newFile(workspace);
    file.filename = parsed.data;
    return await this.fileLifecycleService.uploadFile(
      this.em.fork(),
      file,
      data,
      options,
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

  async list(
    workspace: IdOrEntity<Workspace>,
    args: WorkspaceFileConnectionArgs,
    owner?: FileReferenceOwner,
  ): Promise<ConnectionResult<File>> {
    const id = getWorkspaceId(workspace);
    const { used, ...connectionArgs } = args;
    authorize("read", File);
    if (owner) {
      if (owner.workspace.id !== id) {
        throw new NotFoundException("File owner not found");
      }
      authorize("read", owner);
    }
    const references = owner
      ? (this.workspaceEm as SqlEntityManager)
          .createQueryBuilder(FileReference)
          .select("file")
          .where({
            workspace: id,
            ownerType: wrap(owner, true).__meta.tableName,
            ownerId: owner.id,
          })
          .toRaw()
      : undefined;
    const page = await new ConnectionManager(
      this.workspaceEm as SqlEntityManager,
    ).find(
      FileConnection,
      {
        ...connectionArgs,
        orderBy: args.orderBy ?? {
          field: "createdAt",
          direction: OrderDirection.DESC,
        },
      },
      {
        where: {
          workspace: id,
          ...(used == null ? {} : { isUsed: used }),
          ...(references && { id: { $in: references } }),
        },
      },
    );
    for (const { node } of page.edges) {
      authorize("read", node);
    }
    return page;
  }

  async getFile(fileIdOrEntity: IdOrEntity<File>): Promise<File | null> {
    const workspace = requireWorkspace(this.authContext?.authWorkspace ?? null);
    const id =
      typeof fileIdOrEntity === "string" ? fileIdOrEntity : fileIdOrEntity.id;
    authorize("read", File);
    const file = await this.workspaceEm.findOne(
      File,
      {
        id,
        workspace: workspace.id,
        status: { $ne: FileStatus.DELETING },
      },
      { filters: { activeFile: false }, refresh: true },
    );
    if (file) {
      authorize("read", file);
    }
    return file;
  }

  async findAttachments(
    workspace: IdOrEntity<Workspace>,
    ids: string[],
    em?: EntityManager,
  ) {
    if (!ids.length) {
      return [];
    }
    authorize("read", File);
    const files = await (em ?? this.workspaceEm).find(
      File,
      { id: { $in: ids }, workspace: getWorkspaceId(workspace) },
      em ? { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: "ASC" } } : {},
    );
    for (const file of files) {
      authorize("read", file);
    }
    return files;
  }

  async signFileUrl(
    workspace: IdOrEntity<Workspace>,
    file: File,
  ): Promise<string> {
    authorize("read", File);
    if (
      file.workspace?.id !== getWorkspaceId(workspace) ||
      file.status !== FileStatus.READY ||
      !file.storageKey
    ) {
      throw new NotFoundException("File not found");
    }
    authorize("read", file);
    if (!this.authContext) {
      throw new UnauthorizedException();
    }
    const { apiKey, user } = this.authContext;
    const subject = apiKey ? `api-key:${apiKey.id}` : user && `user:${user.id}`;
    if (!subject) {
      throw new UnauthorizedException();
    }
    const url = await this.fileLinkService.createFileDownloadUrl(
      file.storageKey,
      {
        subject,
      },
    );
    return `${url}#file=${file.id}`;
  }

  importFile(
    workspace: IdOrEntity<Workspace>,
    input: CreateFileInput,
    options?: { background?: false },
  ): Promise<File & { storageKey: string }>;
  importFile(
    workspace: IdOrEntity<Workspace>,
    input: CreateFileInput,
    options: { background?: boolean },
  ): Promise<File>;
  async importFile(
    workspace: IdOrEntity<Workspace>,
    input: CreateFileInput,
    options: { background?: boolean } = {},
  ) {
    const ability = getAuthAbility();
    ability.authorize("create", File);
    const em = this.workspaceEm;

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
    return await this.fileLifecycleService.uploadFileFromUrl(
      em.fork(),
      file,
      input.originalSource,
      {},
      (inspected) => {
        ability.authorize("create", inspected);
      },
    );
  }

  async update(
    workspace: IdOrEntity<Workspace>,
    id: string,
    input: UpdateFileInput,
  ): Promise<File> {
    const workspaceId = getWorkspaceId(workspace);
    authorize("update", File);
    return await this.workspaceEm.transactional(async (em) => {
      const file = await this.findForWrite(em, workspaceId, id);
      authorize("update", file);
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
    });
  }

  async delete(workspace: IdOrEntity<Workspace>, id: string) {
    const workspaceId = getWorkspaceId(workspace);
    authorize("delete", File);
    return await this.workspaceEm.transactional(async (em) => {
      const file = await em.findOne(
        File,
        { id, workspace: workspaceId, status: { $ne: FileStatus.DELETING } },
        {
          filters: { activeFile: false },
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      if (!file) {
        throw new NotFoundException("File not found");
      }
      authorize("delete", file);
      file.status = FileStatus.DELETING;
      file.originalSource = null;
      return file.id;
    });
  }

  private get workspaceEm(): EntityManager {
    if (!this.authContext || !this.em) {
      throw new UnauthorizedException();
    }
    return this.em;
  }

  private newFile(workspace: IdOrEntity<Workspace>): File {
    const file = new File();
    file.workspace = ref(Workspace, getWorkspaceId(workspace));
    file.createdBy = this.auditActor;
    file.lastModifiedAt = new Date();
    file.lastModifiedBy = file.createdBy;
    return file;
  }

  private get auditActor() {
    const member = this.authContext?.member;
    return member ? ref(member) : null;
  }

  private async findForWrite(
    em: EntityManager,
    workspaceId: string,
    id: string,
  ) {
    const file = await em.findOne(
      File,
      { id, workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!file) {
      throw new NotFoundException("File not found");
    }
    return file;
  }
}
