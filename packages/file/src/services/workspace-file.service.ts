import { ref } from "@mikro-orm/core";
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
import type { CreateWorkspaceFileInput } from "../inputs/create-workspace-file.input.js";
import type { UpdateWorkspaceFileInput } from "../inputs/update-workspace-file.input.js";
import type { FileListOptions } from "../interfaces/file-list-options.interface.js";
import type { UploadFileInput } from "../interfaces/upload-file-input.interface.js";
import type { ScopedFileWhere } from "../types/scoped-file-where.type.js";
import { requireWorkspace } from "../utils/require-workspace.util.js";
import { FileService } from "./file.service.js";

const workspaceFileConfig = {
  subjectType: WorkspaceFile,
  scopeWhere: { workspace: { $ne: null } },
};

/** Manages files owned by an authenticated workspace. */
@Injectable()
export class WorkspaceFileService {
  constructor(private readonly fileService: FileService) {}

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
    where: ScopedFileWhere<WorkspaceFile> = {},
    options: FileListOptions & { workspace?: Workspace } = {},
  ): Promise<ConnectionResult<WorkspaceFile>> {
    const { workspace, ...listOptions } = options;
    if (workspace) {
      requireWorkspace(this.currentWorkspace, workspace);
    }
    return await this.fileService.listScopedFiles(
      { ...workspaceFileConfig, connection: WorkspaceFileConnection },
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
    return await this.fileService.getScopedFile(
      workspaceFileConfig,
      fileIdOrEntity,
    );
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
    input: CreateWorkspaceFileInput,
    options?: { background?: false },
  ): Promise<WorkspaceFile & { storageKey: string }>;
  importWorkspaceFile(
    input: CreateWorkspaceFileInput,
    options: { background?: boolean },
  ): Promise<WorkspaceFile>;
  @PreAuthorize("create", WorkspaceFile)
  async importWorkspaceFile(
    input: CreateWorkspaceFileInput,
    options: { background?: boolean } = {},
  ): Promise<WorkspaceFile> {
    return await this.fileService.importScopedFile(
      {
        ...workspaceFileConfig,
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
    input: UpdateWorkspaceFileInput,
  ): Promise<WorkspaceFile> {
    return await this.fileService.updateScopedFile(
      {
        ...workspaceFileConfig,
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
    return await this.fileService.deleteScopedFile(
      workspaceFileConfig,
      fileIdOrEntity,
    );
  }

  private get currentWorkspace(): Workspace | null {
    return (
      (RequestContext.isActive() ? RequestContext.get(Workspace) : undefined) ??
      null
    );
  }

  private newWorkspaceFile(workspace: IdOrEntity<Workspace>): WorkspaceFile {
    const file = this.fileService.createDraft(WorkspaceFile);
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
}
