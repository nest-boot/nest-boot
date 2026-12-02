import type { EntityManager } from '@mikro-orm/core';
import { FileService, FileStorageService } from '@nest-boot/file';
import { BadRequestException, Injectable } from '@nestjs/common';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';

import { uuidIdSchema } from '../schemas/uuid-id.schema.js';

const markdown = remark().use(remarkGfm);
const imageExtensions = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/gif', 'gif'],
  ['image/webp', 'webp'],
  ['image/avif', 'avif'],
]);
const storedReference = 'file:';
const fileMarker = '#file=';

@Injectable()
export class FileMarkdownService {
  constructor(
    private readonly fileStorageService: FileStorageService,
    private readonly fileService: FileService,
  ) {}

  async persist(
    em: EntityManager,
    workspaceId: string,
    value: string,
  ): Promise<{ markdown: string; fileIds: string[] }> {
    const fileIds = new Set<string>();
    const saved = await this.rewriteMarkdownImages(value, async (urls) => {
      const references = new Map<string, { id: string; key?: string }>();
      const staged = new Map<string, string>();
      const replacements = new Map<string, string>();

      for (const url of urls) {
        if (url === this.fileStorageService.missingFileDownloadUrl) {
          continue;
        }
        if (url.startsWith(storedReference)) {
          references.set(url, {
            id: url.slice(storedReference.length).toLowerCase(),
          });
          continue;
        }
        const [source, id] = url.split(fileMarker);
        const key =
          source.startsWith('/') || id !== undefined
            ? this.fileStorageService.parseFileDownloadUrl(source)
            : undefined;
        if (key !== undefined) {
          references.set(url, { id: id?.toLowerCase() ?? '', key });
          continue;
        }
        const parsed = URL.parse(url);
        if (parsed && (await this.fileStorageService.isTemporaryFile(url))) {
          const mimeType = parsed.searchParams.get('response-content-type');
          const extension = mimeType && imageExtensions.get(mimeType);
          if (!extension) {
            throw new BadRequestException('Choose a supported image to upload');
          }
          staged.set(url, extension);
        }
      }

      const ids = [...new Set([...references.values()].map(({ id }) => id))];
      if (ids.some((id) => !uuidIdSchema.safeParse(id).success)) {
        throw new BadRequestException('Invalid image file reference');
      }
      const existing = new Map(
        (await this.fileService.findAttachments(workspaceId, ids, em)).map(
          (file) => [file.id, file],
        ),
      );
      for (const [url, { id, key }] of references) {
        const file = existing.get(id);
        if (!file) {
          replacements.set(url, this.fileStorageService.missingFileDownloadUrl);
          continue;
        }
        if (
          !imageExtensions.has(file.mimeType) ||
          (key !== undefined && key !== file.storageKey)
        ) {
          throw new BadRequestException(
            'Image file is unavailable in this workspace',
          );
        }
        fileIds.add(id);
        replacements.set(url, `${storedReference}${id}`);
      }

      for (const [url, extension] of staged) {
        const file = await this.fileService.storeFromUrl(
          em,
          workspaceId,
          { originalSource: url },

          { extension, allowedMimeTypes: [...imageExtensions.keys()] },
        );
        fileIds.add(file.id);
        replacements.set(url, `${storedReference}${file.id}`);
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
      const ids = urls
        .filter((url) => url.startsWith(storedReference))
        .map((url) => url.slice(storedReference.length))
        .filter((id) => uuidIdSchema.safeParse(id).success);
      const files = await this.fileService.findAttachments(workspaceId, ids);
      const byId = new Map(files.map((file) => [file.id, file]));
      return new Map(
        await Promise.all(
          ids.map(async (id) => {
            const file = byId.get(id);
            const url = file
              ? await this.fileService.signUrl(workspaceId, file)
              : this.fileStorageService.missingFileDownloadUrl;
            return [`${storedReference}${id}`, url] as const;
          }),
        ),
      );
    });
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
