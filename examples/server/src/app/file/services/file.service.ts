import { basename } from 'node:path';

import { EntityManager, LockMode, ref } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/sql';
import { AuthContext, authorize, type Workspace } from '@nest-boot/auth';
import { CustomFieldService } from '@nest-boot/custom-field';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import {
  StorageService,
  type StorageUploadFileFromUrlOptions,
} from '@nest-boot/storage';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import type { Comment } from '@/app/comment/entities/comment.entity.js';
import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { retryOnDeadlock } from '@/app/common/utils/retry-on-deadlock.util.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';

import type { CreateFileInput } from '../dtos/create-file.input.js';
import { FileConnection } from '../dtos/file.connection.js';
import type { UpdateFileInput } from '../dtos/update-file.input.js';
import type { WorkspaceFileConnectionArgs } from '../dtos/workspace-file-connection.args.js';
import { File } from '../entities/file.entity.js';
import { FileDeletion } from '../entities/file-deletion.entity.js';
import { FileReference } from '../entities/file-reference.entity.js';
import { fileIdSchema } from '../schemas/file-id.schema.js';
import { filenameSchema } from '../schemas/filename.schema.js';

@Injectable()
export class FileService {
  private readonly logger = new Logger(FileService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly authContext: AuthContext,
    private readonly cm: ConnectionManager,
    private readonly customFieldService: CustomFieldService,
    private readonly storageService: StorageService,
  ) {}

  async list(
    workspace: Workspace | null,
    args: WorkspaceFileConnectionArgs,
    owner?: Issue | Comment,
  ) {
    const { id } = requireWorkspace(workspace);
    const { used, ...connectionArgs } = args;
    authorize('read', File);
    if (owner) {
      if (owner.workspace.id !== id) {
        throw new NotFoundException('File owner not found');
      }
      authorize('read', owner);
    }
    const references = owner
      ? (this.em as SqlEntityManager)
          .createQueryBuilder(FileReference)
          .select('file')
          .where({ workspace: id, owner })
          .toRaw()
      : undefined;
    return await this.cm.find(
      FileConnection,
      {
        ...connectionArgs,
        orderBy: args.orderBy ?? {
          field: 'createdAt',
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
  }

  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    authorize('read', File);
    return await this.em.findOne(File, {
      id,
      workspace: current.id,
    });
  }

  async findAttachments(
    workspaceId: string,
    ids: string[],
    em?: EntityManager,
  ) {
    if (!ids.length) {
      return [];
    }
    authorize('read', File);
    return await (em ?? this.em).find(
      File,
      { id: { $in: ids }, workspace: workspaceId },
      em ? { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: 'ASC' } } : {},
    );
  }

  async replaceReferences(
    em: EntityManager,
    owner: Issue | Comment,
    fileIds: string[],
  ): Promise<void> {
    // RLS verifies the owner and files before allowing an insert.
    await em.flush();
    const workspace = owner.workspace.id;
    const current = await em.find(FileReference, { workspace, owner });
    const requested = new Set(fileIds);
    for (const reference of current) {
      if (!requested.delete(reference.file.id)) {
        em.remove(reference);
      }
    }
    for (const file of requested) {
      em.persist(
        em.create(FileReference, { workspace, file, owner: ref(owner) }),
      );
    }
  }

  async signUrl(workspaceId: string, file: File): Promise<string> {
    authorize('read', File);
    if (file.workspace.id !== workspaceId) {
      throw new NotFoundException('File not found');
    }
    const { apiKey, user } = this.authContext;
    const subject = apiKey ? `api-key:${apiKey.id}` : user && `user:${user.id}`;
    if (!subject) {
      throw new UnauthorizedException();
    }
    const url = await this.storageService.createFileDownloadUrl(
      file.storageKey,
      {
        subject,
      },
    );
    return `${url}#file=${file.id}`;
  }

  async create(workspace: Workspace | null, input: CreateFileInput) {
    const { id } = requireWorkspace(workspace);
    return await this.withUploads((em, keys) =>
      this.storeFromUrl(em, id, input, keys),
    );
  }

  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateFileInput,
  ): Promise<File> {
    const current = requireWorkspace(workspace);
    authorize('update', File);
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async (em) => {
          const file = await this.findForWrite(em, current.id, id);
          authorize('update', file);
          const { customFields, ...fields } = input;
          if (customFields?.length) {
            await this.customFieldService.apply(
              em,
              file,
              'update',
              customFields,
            );
          }
          return em.assign(
            file,
            { ...fields, updatedBy: getAuditActor(this.authContext) },
            { ignoreUndefined: true },
          );
        },
        { clear: true },
      ),
    );
  }

  async delete(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    authorize('delete', File);
    const file = await this.em.transactional(async (em) => {
      const file = await this.findForWrite(em, current.id, id);
      const reference = await em.findOne(
        FileReference,
        { workspace: current.id, file: file.id },
        { fields: ['id'] },
      );
      if (reference) {
        throw new ConflictException(
          'Remove the file from issues and comments before deleting it',
        );
      }
      em.remove(file);
      return file;
    });

    await this.purgeFile(file.storageKey);
    return file.id;
  }

  async purgeDeletedFiles(): Promise<void> {
    const files = await this.em.find(FileDeletion, {});
    const failures: unknown[] = [];
    for (const { storageKey } of files) {
      try {
        await this.purgeFile(storageKey);
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length > 0) {
      throw new AggregateError(failures, 'Could not clean up deleted files');
    }
  }

  async withUploads<T>(
    write: (em: EntityManager, uploadedKeys: string[]) => Promise<T>,
  ): Promise<T> {
    const uploadedKeys: string[] = [];
    try {
      return await this.em.transactional((em) => write(em, uploadedKeys), {
        clear: true,
      });
    } catch (error) {
      if (uploadedKeys.length) {
        await this.storageService.deleteFile(uploadedKeys).catch(() => {
          this.logger.warn('Could not remove files from a failed write');
        });
      }
      throw error;
    }
  }

  async storeFromUrl(
    em: EntityManager,
    workspaceId: string,
    input: CreateFileInput,
    uploadedKeys: string[],
    options?: StorageUploadFileFromUrlOptions,
  ): Promise<File> {
    authorize('create', File);
    const storageKey = await this.storageService.uploadFileFromUrl(
      input.originalSource,
      options,
    );
    uploadedKeys.push(storageKey);
    const storedName = basename(storageKey);
    const id = fileIdSchema.parse(storedName.split('.', 1)[0]);
    const stat = await this.storageService.statFile(storageKey);
    if (!stat) {
      throw new NotFoundException('Uploaded object not found');
    }
    const actor = getAuditActor(this.authContext);
    const sourceName = basename(new URL(input.originalSource).pathname);
    let filename = filenameSchema.safeParse(sourceName);
    try {
      filename = filenameSchema.safeParse(decodeURIComponent(sourceName));
    } catch {
      // Keep the original path segment when it has invalid percent encoding.
    }
    const mimeType = stat.contentType?.split(';', 1)[0].trim().toLowerCase();
    const file = em.create(File, {
      id,
      workspace: workspaceId,
      storageKey,
      filename:
        input.filename ?? (filename.success ? filename.data : storedName),
      mimeType: mimeType?.length ? mimeType : 'application/octet-stream',
      size: stat.size,
      alt: input.alt ?? null,
      createdBy: actor,
      updatedBy: actor,
    });
    await this.customFieldService.apply(
      em,
      file,
      'create',
      input.customFields ?? [],
    );
    em.persist(file);
    return file;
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
      throw new NotFoundException('File not found');
    }
    return file;
  }

  private async purgeFile(storageKey: string): Promise<void> {
    await this.storageService.deleteFile(storageKey);
    await this.em.nativeDelete(FileDeletion, { storageKey });
  }
}
