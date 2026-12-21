import { type FilterQuery, ref } from "@mikro-orm/core";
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
import { UserFileRepository } from "../repositories/user-file.repository.js";
import { requireUser } from "../utils/require-user.util.js";
import { FileService } from "./file.service.js";

/** Manages files owned by an authenticated user. */
@Injectable()
export class UserFileService {
  private readonly config;

  constructor(
    private readonly fileService: FileService,
    userFileRepository: UserFileRepository,
  ) {
    this.config = {
      subjectType: UserFile,
      connection: UserFileConnection,
      scopeWhere: { user: { $ne: null } },
      repository: userFileRepository,
    };
  }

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
    where: FilterQuery<UserFile> = {},
    options: FileListOptions & { user?: User } = {},
  ): Promise<ConnectionResult<UserFile>> {
    const { user, ...listOptions } = options;
    if (user) {
      requireUser(this.currentUser, user);
    }
    return await this.fileService.listScopedFiles(
      this.config,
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
    return await this.fileService.getScopedFile(this.config, fileIdOrEntity);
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
        subjectType: UserFile,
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
      this.config,
      fileIdOrEntity,
      input,
    );
  }

  @PreAuthorize("delete", UserFile)
  async deleteUserFile(fileIdOrEntity: IdOrEntity<File>): Promise<string> {
    return await this.fileService.deleteScopedFile(this.config, fileIdOrEntity);
  }

  private get currentUser(): User | null {
    return (
      (RequestContext.isActive() ? RequestContext.get(User) : undefined) ?? null
    );
  }

  private newUserFile(user: IdOrEntity<User>): UserFile {
    return this.config.repository.create(
      {
        user: ref(User, typeof user === "string" ? user : user.id),
        lastModifiedAt: new Date(),
      },
      { partial: true, persist: false },
    );
  }
}
