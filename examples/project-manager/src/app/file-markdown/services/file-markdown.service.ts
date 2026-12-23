import { EntityManager, LockMode } from '@mikro-orm/core';
import { authorize } from '@nest-boot/auth';
import { ConfigService } from '@nest-boot/config';
import {
  FileService,
  isPermanentFileKey,
  type WorkspaceFile,
  type WorkspaceFileConnectionArgs,
  WorkspaceFileService,
} from '@nest-boot/file';
import { OrderDirection } from '@nest-boot/graphql-connection';
import { BadRequestException, Injectable } from '@nestjs/common';
import { chunk } from 'lodash-es';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';

import { Issue } from '@/app/issue/entities/issue.entity.js';
import type { IssueDescriptionFile } from '@/app/issue/entities/issue-description-file.entity.js';
import { IssueComment } from '@/app/issue-comment/entities/issue-comment.entity.js';
import type { IssueCommentBodyFile } from '@/app/issue-comment/entities/issue-comment-body-file.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';
import type { ProjectDescriptionFile } from '@/app/project/entities/project-description-file.entity.js';
import type { ProjectComment } from '@/app/project-comment/entities/project-comment.entity.js';
import type { ProjectCommentBodyFile } from '@/app/project-comment/entities/project-comment-body-file.entity.js';

import { IssueCommentBodyFileRepository } from '../repositories/issue-comment-body-file.repository.js';
import { IssueDescriptionFileRepository } from '../repositories/issue-description-file.repository.js';
import { ProjectCommentBodyFileRepository } from '../repositories/project-comment-body-file.repository.js';
import { ProjectDescriptionFileRepository } from '../repositories/project-description-file.repository.js';
import { planMarkdownLinks } from '../utils/plan-markdown-links.util.js';

const markdown = remark().use(remarkGfm);
const imageTypes = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
]);

@Injectable()
export class FileMarkdownService {
  constructor(
    private readonly issueDescriptionFileRepository: IssueDescriptionFileRepository,
    private readonly issueCommentBodyFileRepository: IssueCommentBodyFileRepository,
    private readonly projectCommentBodyFileRepository: ProjectCommentBodyFileRepository,
    private readonly projectDescriptionFileRepository: ProjectDescriptionFileRepository,
    private readonly em: EntityManager,
    private readonly fileService: FileService,
    private readonly workspaceFileService: WorkspaceFileService,
    private readonly configService: ConfigService,
  ) {}

  async persist(
    value: string,
  ): Promise<{ markdown: string; fileIds: string[] }> {
    const fileIds = new Set<string>();
    const saved = await this.rewriteMarkdownImages(value, async (urls) => {
      const files = await this.resolveImages(urls, true);
      const replacements = new Map<string, string>();
      for (const [url, file] of files) {
        if (file) {
          fileIds.add(file.id);
        }
        replacements.set(
          url,
          file?.storageKey
            ? this.fileService.getFileUrl(file.storageKey)
            : this.fileService.missingFileUrl,
        );
      }
      return replacements;
    });
    if (saved.length > 20_000) {
      throw new BadRequestException(
        'Markdown must be at most 20,000 characters',
      );
    }
    return { markdown: saved, fileIds: [...fileIds] };
  }

  async sync(
    owner: Issue | IssueComment | ProjectComment | Project,
    fileIds: readonly string[],
  ): Promise<void> {
    const current = await this.links(owner).getResultList();
    const { remove, add } = planMarkdownLinks<
      | IssueDescriptionFile
      | IssueCommentBodyFile
      | ProjectCommentBodyFile
      | ProjectDescriptionFile
    >(current, fileIds);
    this.em.remove(remove);
    const workspace = owner.workspace.id;
    for (const file of add) {
      if (owner instanceof Issue) {
        this.issueDescriptionFileRepository.create(
          { workspace, issue: owner, file },
          { persist: true },
        );
      } else if (owner instanceof Project) {
        this.projectDescriptionFileRepository.create(
          { workspace, project: owner, file },
          { persist: true },
        );
      } else if (owner instanceof IssueComment) {
        this.issueCommentBodyFileRepository.create(
          { workspace, comment: owner, file },
          { persist: true },
        );
      } else {
        this.projectCommentBodyFileRepository.create(
          { workspace, comment: owner, file },
          { persist: true },
        );
      }
    }
  }

  async listFiles(
    owner: Issue | IssueComment | ProjectComment | Project,
    args: WorkspaceFileConnectionArgs,
  ) {
    authorize('read', owner);
    const files = this.links(owner, 'file').toRaw();
    return await this.workspaceFileService.listWorkspaceFiles(args, {
      id: { $in: files },
    });
  }

  private links(
    owner: Issue | IssueComment | ProjectComment | Project,
    field: '*' | 'file' = '*',
  ) {
    const workspace = owner.workspace.id;
    if (owner instanceof Issue) {
      return this.issueDescriptionFileRepository
        .createQueryBuilder()
        .select([field])
        .where({ workspace, issue: owner.id });
    }
    if (owner instanceof Project) {
      return this.projectDescriptionFileRepository
        .createQueryBuilder()
        .select([field])
        .where({ workspace, project: owner.id });
    }
    if (owner instanceof IssueComment) {
      return this.issueCommentBodyFileRepository
        .createQueryBuilder()
        .select([field])
        .where({ workspace, comment: owner.id });
    }
    return this.projectCommentBodyFileRepository
      .createQueryBuilder()
      .select([field])
      .where({ workspace, comment: owner.id });
  }

  async sign(value: string): Promise<string> {
    return await this.rewriteMarkdownImages(value, async (urls) => {
      const files = await this.resolveImages(urls);
      return new Map(
        await Promise.all(
          Array.from(files, async ([url, file]) => {
            const signed = file
              ? await this.workspaceFileService.signWorkspaceFileUrl(file)
              : null;
            return [url, signed ?? this.fileService.missingFileUrl] as const;
          }),
        ),
      );
    });
  }

  private async resolveImages(urls: string[], forSave = false) {
    const references = new Map<string, string>();
    for (const url of urls) {
      if (url === this.fileService.missingFileUrl) {
        continue;
      }
      const key = this.fileService.parseFileUrl(url);
      if (!(key && this.isManagedUrl(url, key))) {
        if (forSave && (await this.fileService.isTemporaryFile(url))) {
          throw new BadRequestException(
            'Create the file before referencing it in Markdown',
          );
        }
        continue;
      }
      if (!isPermanentFileKey(key)) {
        throw new BadRequestException('Invalid image file reference');
      }
      references.set(url, key);
    }
    const keys = [...new Set(references.values())].sort();
    const byKey = new Map<string, WorkspaceFile>();
    // Use a stable batch order when locking shared files.
    for (const batch of chunk(keys, 100)) {
      const page = await this.workspaceFileService.listWorkspaceFiles(
        {
          first: batch.length,
          orderBy: { field: 'id', direction: OrderDirection.ASC },
        },
        { storageKey: { $in: batch } },
        forSave ? { lockMode: LockMode.PESSIMISTIC_READ } : undefined,
      );
      for (const { node } of page.edges) {
        if (node.storageKey) {
          byKey.set(node.storageKey, node);
        }
      }
    }
    return new Map(
      Array.from(references, ([url, key]) => {
        const file = byKey.get(key);
        if (file && (!file.mimeType || !imageTypes.has(file.mimeType))) {
          throw new BadRequestException(
            'Image file is unavailable in this workspace',
          );
        }
        return [url, file] as const;
      }),
    );
  }

  private isManagedUrl(url: string, key: string): boolean {
    if (url.startsWith('/')) {
      return true;
    }
    const canonical = this.fileService.getFileUrl(key);
    const origin = this.configService.get('APP_URL', 'http://localhost:3000');
    return URL.parse(url)?.origin === URL.parse(canonical, origin)?.origin;
  }

  private async rewriteMarkdownImages(
    description: string,
    replacementsFor: (urls: string[]) => Promise<Map<string, string>>,
  ): Promise<string> {
    if (!description) {
      return description;
    }

    const tree = markdown.parse(description);
    const imageReferences = new Set<string>();
    visit(tree, 'imageReference', ({ identifier }) => {
      imageReferences.add(identifier);
    });
    const images = new Map<string, { url: string }[]>();
    visit(tree, ['image', 'definition'] as const, (node) => {
      if (
        node.type === 'definition' &&
        !imageReferences.delete(node.identifier)
      ) {
        return;
      }
      const nodes = images.get(node.url) ?? [];
      nodes.push(node);
      images.set(node.url, nodes);
    });
    if (!images.size) {
      return description;
    }

    const replacements = await replacementsFor([...images.keys()]);
    let changed = false;
    for (const [url, nodes] of images) {
      const replacement = replacements.get(url);
      if (replacement && replacement !== url) {
        for (const node of nodes) {
          node.url = replacement;
        }
        changed = true;
      }
    }
    return changed ? markdown.stringify(tree) : description;
  }
}
