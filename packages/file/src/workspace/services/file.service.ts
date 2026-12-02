import { basename } from "node:path";

import { EntityManager, LockMode, ref, wrap } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { AuthContext, authorize, Workspace } from "@nest-boot/auth";
import {
  ConnectionManager,
  type ConnectionResult,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";

import { FileStatus } from "../../enums/file-status.enum.js";
import type { UploadFileFromUrlOptions } from "../../interfaces/upload-file-from-url-options.interface.js";
import { FileStorageService } from "../../services/file-storage.service.js";
import { ManagedFileService } from "../../services/managed-file.service.js";
import type { CreateFileInput } from "../dtos/create-file.input.js";
import { FileConnection } from "../dtos/file.connection.js";
import type { UpdateFileInput } from "../dtos/update-file.input.js";
import type { WorkspaceFileConnectionArgs } from "../dtos/workspace-file-connection.args.js";
import { File } from "../entities/file.entity.js";
import type { FileReference } from "../entities/file-reference.entity.js";
import type { WorkspaceFileOwner } from "../interfaces/workspace-file-owner.interface.js";
import { filenameSchema } from "../schemas/filename.schema.js";
import { requireWorkspace } from "../utils/require-workspace.util.js";

@Injectable()
export class FileService {
  constructor(
    private readonly em: EntityManager,
    private readonly authContext: AuthContext,
    private readonly fileStorageService: FileStorageService,
    private readonly managedFileService: ManagedFileService,
  ) {}

  async list(
    workspace: Workspace | null,
    args: WorkspaceFileConnectionArgs,
    owner?: WorkspaceFileOwner,
  ): Promise<ConnectionResult<File>> {
    const { id } = requireWorkspace(workspace);
    const { used, ...connectionArgs } = args;
    authorize("read", File);
    if (owner) {
      if (owner.workspace.id !== id) {
        throw new NotFoundException("File owner not found");
      }
      authorize("read", owner);
    }
    const references = owner
      ? (this.em as SqlEntityManager)
          .createQueryBuilder(
            this.managedFileService.entities
              .FileReference as typeof FileReference,
          )
          .select("file")
          .where({
            workspace: id,
            ownerType: wrap(owner, true).__meta.tableName,
            ownerId: owner.id,
          })
          .toRaw()
      : undefined;
    const page = await new ConnectionManager(this.em as SqlEntityManager).find(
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

  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    authorize("read", File);
    const file = await this.em.findOne(File, {
      id,
      workspace: current.id,
    });
    if (file) {
      authorize("read", file);
    }
    return file;
  }

  async findAttachments(
    workspaceId: string,
    ids: string[],
    em?: EntityManager,
  ) {
    if (!ids.length) {
      return [];
    }
    authorize("read", File);
    const files = await (em ?? this.em).find(
      File,
      { id: { $in: ids }, workspace: workspaceId },
      em ? { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: "ASC" } } : {},
    );
    for (const file of files) {
      authorize("read", file);
    }
    return files;
  }

  async signUrl(workspaceId: string, file: File): Promise<string> {
    authorize("read", File);
    if (
      file.workspace?.id !== workspaceId ||
      file.status !== FileStatus.READY
    ) {
      throw new NotFoundException("File not found");
    }
    authorize("read", file);
    const { apiKey, user } = this.authContext;
    const subject = apiKey ? `api-key:${apiKey.id}` : user && `user:${user.id}`;
    if (!subject) {
      throw new UnauthorizedException();
    }
    const url = await this.fileStorageService.createFileDownloadUrl(
      file.storageKey,
      {
        subject,
      },
    );
    return `${url}#file=${file.id}`;
  }

  async create(workspace: Workspace | null, input: CreateFileInput) {
    const { id } = requireWorkspace(workspace);
    return await this.storeFromUrl(this.em, id, input);
  }

  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateFileInput,
  ): Promise<File> {
    const current = requireWorkspace(workspace);
    authorize("update", File);
    return await this.em.transactional(async (em) => {
      const file = await this.findForWrite(em, current.id, id);
      authorize("update", file);
      return em.assign(
        file,
        {
          ...input,
          lastModifiedAt: new Date(),
          lastModifiedBy: this.auditActor,
        },
        { ignoreUndefined: true },
      );
    });
  }

  async delete(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    authorize("delete", File);
    return await this.em.transactional(async (em) => {
      const file = await this.findForWrite(em, current.id, id);
      authorize("delete", file);
      file.status = FileStatus.DELETING;
      return file.id;
    });
  }

  async storeFromUrl(
    em: EntityManager,
    workspaceId: string,
    input: CreateFileInput,
    options?: UploadFileFromUrlOptions,
  ): Promise<File> {
    authorize("create", File);
    const sourceName = basename(
      URL.parse(input.originalSource)?.pathname ?? "",
    );
    let filename = filenameSchema.safeParse(sourceName);
    try {
      filename = filenameSchema.safeParse(decodeURIComponent(sourceName));
    } catch {
      // Keep the original path segment when it has invalid percent encoding.
    }
    const file = new File();
    file.workspace = ref(Workspace, workspaceId);
    file.createdBy = this.auditActor;
    file.lastModifiedAt = new Date();
    file.lastModifiedBy = file.createdBy;
    file.alt = input.alt ?? null;
    const name =
      input.filename ?? (filename.success ? filename.data : undefined);
    if (name !== undefined) {
      file.filename = name;
    }
    return await this.managedFileService.uploadFileFromUrl(
      em,
      file,
      input.originalSource,
      options,
      (candidate) => {
        authorize("create", candidate);
      },
    );
  }

  private get auditActor() {
    const member = this.authContext.member;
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
