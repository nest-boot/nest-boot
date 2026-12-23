import { type ObjectQuery, ref } from "@mikro-orm/core";
import {
  PostAuthorize,
  PreAuthorize,
  Workspace,
  WorkspaceMember,
} from "@nest-boot/auth";
import type { IdOrEntity } from "@nest-boot/database";
import type { ConnectionResult } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { Injectable } from "@nestjs/common";

import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";
import type { WorkspaceFileConnectionArgs } from "../dtos/workspace-file-connection.args.js";
import type { File } from "../entities/file.entity.js";
import { WorkspaceFile } from "../entities/workspace-file.entity.js";
import type { WorkspaceFileCreateInput } from "../inputs/workspace-file-create.input.js";
import type { WorkspaceFileUpdateInput } from "../inputs/workspace-file-update.input.js";
import type { FileListOptions } from "../interfaces/file-list-options.interface.js";
import type { UploadFileInput } from "../interfaces/upload-file-input.interface.js";
import { WorkspaceFileRepository } from "../repositories/workspace-file.repository.js";
import { requireWorkspace } from "../utils/require-workspace.util.js";
import { FileService } from "./file.service.js";

/** Manages files owned by an authenticated workspace. */
@Injectable()
export class WorkspaceFileService {
  private readonly config;

  constructor(
    private readonly fileService: FileService,
    workspaceFileRepository: WorkspaceFileRepository,
  ) {
    this.config = {
      subjectType: WorkspaceFile,
      connection: WorkspaceFileConnection,
      scopeWhere: { workspace: { $ne: null } },
      repository: workspaceFileRepository,
    };
  }

  async uploadWorkspaceFile(
    workspace: IdOrEntity<Workspace>,
    input: UploadFileInput,
  ): Promise<WorkspaceFile & { storageKey: string }> {
    const file = this.newWorkspaceFile(workspace);
    return await this.fileService.uploadScopedFile(file, input, WorkspaceFile);
  }

  @PreAuthorize("read", WorkspaceFile)
  async listWorkspaceFiles(
    args: WorkspaceFileConnectionArgs,
    where: ObjectQuery<WorkspaceFile> = {},
    options: FileListOptions & { workspace?: Workspace } = {},
  ): Promise<ConnectionResult<WorkspaceFile>> {
    const { workspace, ...listOptions } = options;
    if (workspace) {
      requireWorkspace(this.currentWorkspace, workspace);
    }
    return await this.fileService.listScopedFiles(
      this.config,
      args,
      where,
      listOptions,
    );
  }

  @PreAuthorize("read", WorkspaceFile)
  @PostAuthorize("read")
  async getWorkspaceFile(
    fileIdOrEntity: IdOrEntity<File>,
    workspace?: Workspace,
  ): Promise<WorkspaceFile | null> {
    if (workspace) {
      requireWorkspace(this.currentWorkspace, workspace);
    }
    return await this.fileService.getScopedFile(this.config, fileIdOrEntity);
  }

  async isWorkspaceFileUsed(file: WorkspaceFile): Promise<boolean> {
    return await this.fileService.isFileUsed(file);
  }

  @PreAuthorize("read", WorkspaceFile)
  async signWorkspaceFileUrl(
    fileIdOrEntity: IdOrEntity<File>,
  ): Promise<string | null> {
    return await this.fileService.signScopedFileUrl(
      fileIdOrEntity,
      WorkspaceFile,
    );
  }

  importWorkspaceFile(
    input: WorkspaceFileCreateInput,
    options?: { background?: false },
  ): Promise<WorkspaceFile & { storageKey: string }>;
  importWorkspaceFile(
    input: WorkspaceFileCreateInput,
    options: { background?: boolean },
  ): Promise<WorkspaceFile>;
  @PreAuthorize("create", WorkspaceFile)
  async importWorkspaceFile(
    input: WorkspaceFileCreateInput,
    options: { background?: boolean } = {},
  ): Promise<WorkspaceFile> {
    return await this.fileService.importScopedFile(
      {
        subjectType: WorkspaceFile,
        createFile: () =>
          this.newWorkspaceFile(requireWorkspace(this.currentWorkspace)),
      },
      input,
      options,
    );
  }

  @PreAuthorize("update", WorkspaceFile)
  async updateWorkspaceFile(
    fileIdOrEntity: IdOrEntity<File>,
    input: WorkspaceFileUpdateInput,
  ): Promise<WorkspaceFile> {
    return await this.fileService.updateScopedFile(
      {
        ...this.config,
        applyAudit: (file) => {
          file.lastModifiedBy = this.auditActor;
        },
      },
      fileIdOrEntity,
      input,
    );
  }

  @PreAuthorize("delete", WorkspaceFile)
  async deleteWorkspaceFile(fileIdOrEntity: IdOrEntity<File>): Promise<string> {
    return await this.fileService.deleteScopedFile(this.config, fileIdOrEntity);
  }

  private get currentWorkspace(): Workspace | null {
    return (
      (RequestContext.isActive() ? RequestContext.get(Workspace) : undefined) ??
      null
    );
  }

  private newWorkspaceFile(workspace: IdOrEntity<Workspace>): WorkspaceFile {
    const actor = this.auditActor;
    return this.config.repository.create(
      {
        workspace: ref(
          Workspace,
          typeof workspace === "string" ? workspace : workspace.id,
        ),
        createdBy: actor,
        lastModifiedAt: new Date(),
        lastModifiedBy: actor,
      },
      { partial: true, persist: false },
    );
  }

  private get auditActor() {
    const member = RequestContext.isActive()
      ? RequestContext.get(WorkspaceMember)
      : undefined;
    return member ? ref(member) : null;
  }
}
