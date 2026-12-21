import { ref } from "@mikro-orm/core";
import { PostAuthorize, PreAuthorize, User } from "@nest-boot/auth";
import type { IdOrEntity } from "@nest-boot/database";
import type { ConnectionResult } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { Injectable } from "@nestjs/common";

import { UserFileConnection } from "../dtos/user-file.connection.js";
import type { UserFileConnectionArgs } from "../dtos/user-file-connection.args.js";
import type { File } from "../entities/file.entity.js";
import { UserFile } from "../entities/user-file.entity.js";
import type { CreateUserFileInput } from "../inputs/create-user-file.input.js";
import type { UpdateUserFileInput } from "../inputs/update-user-file.input.js";
import type { FileListOptions } from "../interfaces/file-list-options.interface.js";
import type { UploadFileInput } from "../interfaces/upload-file-input.interface.js";
import type { ScopedFileWhere } from "../types/scoped-file-where.type.js";
import { requireUser } from "../utils/require-user.util.js";
import { FileService } from "./file.service.js";

const userFileConfig = {
  subjectType: UserFile,
  scopeWhere: { user: { $ne: null } },
};

/** Manages files owned by an authenticated user. */
@Injectable()
export class UserFileService {
  constructor(private readonly fileService: FileService) {}

  async uploadUserFile(
    user: IdOrEntity<User>,
    input: UploadFileInput,
  ): Promise<UserFile & { storageKey: string }> {
    const file = this.newUserFile(user);
    return await this.fileService.uploadScopedFile(file, input, UserFile);
  }

  @PreAuthorize("read", UserFile)
  async listUserFiles(
    args: UserFileConnectionArgs,
    where: ScopedFileWhere<UserFile> = {},
    options: FileListOptions & { user?: User } = {},
  ): Promise<ConnectionResult<UserFile>> {
    const { user, ...listOptions } = options;
    if (user) {
      requireUser(this.currentUser, user);
    }
    return await this.fileService.listScopedFiles(
      { ...userFileConfig, connection: UserFileConnection },
      args,
      where,
      listOptions,
    );
  }

  @PreAuthorize("read", UserFile)
  @PostAuthorize("read")
  async getUserFile(
    fileIdOrEntity: IdOrEntity<File>,
    user?: User,
  ): Promise<UserFile | null> {
    if (user) {
      requireUser(this.currentUser, user);
    }
    return await this.fileService.getScopedFile(userFileConfig, fileIdOrEntity);
  }

  async isUserFileUsed(file: UserFile): Promise<boolean> {
    return await this.fileService.isFileUsed(file);
  }

  @PreAuthorize("read", UserFile)
  async signUserFileUrl(
    fileIdOrEntity: IdOrEntity<File>,
  ): Promise<string | null> {
    return await this.fileService.signScopedFileUrl(fileIdOrEntity, UserFile);
  }

  importUserFile(
    input: CreateUserFileInput,
    options?: { background?: false },
  ): Promise<UserFile & { storageKey: string }>;
  importUserFile(
    input: CreateUserFileInput,
    options: { background?: boolean },
  ): Promise<UserFile>;
  @PreAuthorize("create", UserFile)
  async importUserFile(
    input: CreateUserFileInput,
    options: { background?: boolean } = {},
  ): Promise<UserFile> {
    return await this.fileService.importScopedFile(
      {
        ...userFileConfig,
        createFile: () => this.newUserFile(requireUser(this.currentUser)),
      },
      input,
      options,
    );
  }

  @PreAuthorize("update", UserFile)
  async updateUserFile(
    fileIdOrEntity: IdOrEntity<File>,
    input: UpdateUserFileInput,
  ): Promise<UserFile> {
    return await this.fileService.updateScopedFile(
      userFileConfig,
      fileIdOrEntity,
      input,
    );
  }

  @PreAuthorize("delete", UserFile)
  async deleteUserFile(fileIdOrEntity: IdOrEntity<File>): Promise<string> {
    return await this.fileService.deleteScopedFile(
      userFileConfig,
      fileIdOrEntity,
    );
  }

  private get currentUser(): User | null {
    return (
      (RequestContext.isActive() ? RequestContext.get(User) : undefined) ?? null
    );
  }

  private newUserFile(user: IdOrEntity<User>): UserFile {
    const file = this.fileService.createDraft(UserFile);
    file.user = ref(User, typeof user === "string" ? user : user.id);
    file.lastModifiedAt = new Date();
    return file;
  }
}
