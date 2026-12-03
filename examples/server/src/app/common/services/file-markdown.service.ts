import { type EntityManager, LockMode } from '@mikro-orm/core';
import { type File, FileService } from '@nest-boot/file';
import { OrderDirection } from '@nest-boot/graphql-connection';
import { BadRequestException, Injectable } from '@nestjs/common';
import { chunk } from 'lodash-es';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';

import { uuidIdSchema } from '../schemas/uuid-id.schema.js';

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
  constructor(private readonly fileService: FileService) {}

  async persist(
    em: EntityManager,
    workspaceId: string,
    value: string,
  ): Promise<{ markdown: string; fileIds: string[] }> {
    const fileIds = new Set<string>();
    const saved = await this.rewriteMarkdownImages(value, async (urls) => {
      const files = await this.resolveImages(workspaceId, urls, em);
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

  async sign(workspaceId: string, value: string): Promise<string> {
    return await this.rewriteMarkdownImages(value, async (urls) => {
      const files = await this.resolveImages(workspaceId, urls);
      return new Map(
        await Promise.all(
          Array.from(
            files,
            async ([url, file]) =>
              [
                url,
                file?.storageKey
                  ? await this.fileService.signFileUrl(workspaceId, file)
                  : this.fileService.missingFileUrl,
              ] as const,
          ),
        ),
      );
    });
  }

  private async resolveImages(
    workspaceId: string,
    urls: string[],
    em?: EntityManager,
  ) {
    const references = new Map<string, { id: string; key?: string }>();
    for (const url of urls) {
      if (url === this.fileService.missingFileUrl) {
        continue;
      }
      // Previously stored Markdown used file:<uuid>. The next edit normalizes it.
      const legacy = url.startsWith('file:');
      const key = this.fileService.parseFileUrl(url);
      if (!legacy && !(key && this.isManagedUrl(url, key))) {
        if (em && (await this.fileService.isTemporaryFile(url))) {
          throw new BadRequestException(
            'Create the file before referencing it in Markdown',
          );
        }
        continue;
      }
      const filename = key?.slice(key.lastIndexOf('/') + 1);
      const id = uuidIdSchema.safeParse(
        legacy ? url.slice(5) : filename?.split('.')[0],
      );
      if (!id.success) {
        throw new BadRequestException('Invalid image file reference');
      }
      references.set(url, { id: id.data.toLowerCase(), key });
    }
    const ids = [...new Set(Array.from(references.values(), ({ id }) => id))];
    const byId = new Map<string, File>();
    // Lock in ID order across batches when synchronizing references.
    for (const batch of chunk(ids.sort(), 100)) {
      const page = await this.fileService.listFiles(
        workspaceId,
        {
          first: batch.length,
          orderBy: { field: 'id', direction: OrderDirection.ASC },
        },
        { id: { $in: batch } },
        em ? { em, lockMode: LockMode.PESSIMISTIC_READ } : undefined,
      );
      for (const { node } of page.edges) {
        byId.set(node.id, node);
      }
    }
    return new Map(
      Array.from(references, ([url, { id, key }]) => {
        const file = byId.get(id);
        if (
          file &&
          (!file.mimeType ||
            !imageTypes.has(file.mimeType) ||
            (key !== undefined && key !== file.storageKey))
        ) {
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
    const origin = process.env.APP_URL ?? 'http://localhost:3000';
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
