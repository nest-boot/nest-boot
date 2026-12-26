import type { MastraDBMessage } from '@mastra/core/agent';
import type { StorageThreadType } from '@mastra/core/memory';
import {
  MemoryStorage,
  type StorageListMessagesInput,
  type StorageListMessagesOutput,
  type StorageListThreadsInput,
  type StorageListThreadsOutput,
  type StorageResourceType,
} from '@mastra/core/storage';
import {
  EntityManager,
  type FilterQuery,
  LockMode,
  raw,
} from '@mikro-orm/core';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import type { AgentConversation } from '../entities/agent-conversation.entity.js';
import type { AgentMemory } from '../entities/agent-memory.entity.js';
import type { AgentMessage } from '../entities/agent-message.entity.js';
import { AgentConversationRepository } from '../repositories/agent-conversation.repository.js';
import { AgentMemoryRepository } from '../repositories/agent-memory.repository.js';
import { AgentMessageRepository } from '../repositories/agent-message.repository.js';
import { getAgentMemoryOwner } from '../utils/get-agent-memory-owner.util.js';

@Injectable()
export class MikroORMMemoryStorage extends MemoryStorage {
  override readonly supportsPartialThreadUpdate = true;
  override readonly supportsAtomicWorkingMemoryMerge = true;

  constructor(
    private readonly em: EntityManager,
    private readonly agentConversationRepository: AgentConversationRepository,
    private readonly agentMemoryRepository: AgentMemoryRepository,
    private readonly agentMessageRepository: AgentMessageRepository,
  ) {
    super();
  }

  async findResourceScope() {
    const owner = getAgentMemoryOwner();
    const memory = await this.agentMemoryRepository.findOne(owner, {
      fields: ['id'],
    });
    return { workspace: owner.workspace, resourceId: memory?.id };
  }

  async ensureResourceId() {
    const { resourceId } = await this.findResourceScope();
    if (resourceId) {
      return resourceId;
    }
    // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Resolve concurrent owner creation using the unique constraint.
    const memory = await this.agentMemoryRepository.upsert(
      getAgentMemoryOwner(),
      {
        onConflictFields: ['workspace', 'ownerKey'],
        onConflictAction: 'ignore',
      },
    );
    return memory.id;
  }

  override async getThreadById({
    threadId,
    resourceId,
  }: Parameters<MemoryStorage['getThreadById']>[0]) {
    const scope = await this.findResourceScope();
    if (!scope.resourceId) {
      return null;
    }
    this.assertResourceId(scope.resourceId, resourceId);
    const thread = await this.agentConversationRepository.findOne({
      ...scope,
      id: threadId,
    });
    return thread?.toThread() ?? null;
  }

  override async saveThread({ thread }: { thread: StorageThreadType }) {
    const scope = await this.scope(thread.resourceId);
    return await this.em.transactional(async () => {
      const existing = await this.agentConversationRepository.findOne(
        { ...scope, id: thread.id },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      const saved =
        existing ??
        this.agentConversationRepository.create({
          ...scope,
          id: thread.id,
          createdAt: thread.createdAt,
        });
      saved.title = thread.title;
      saved.metadata = thread.metadata;
      saved.updatedAt = new Date();
      return saved.toThread();
    });
  }

  override async updateThread({
    id,
    title,
    metadata,
  }: Parameters<MemoryStorage['updateThread']>[0]) {
    const scope = await this.scope();
    return await this.em.transactional(async () => {
      const thread = await this.agentConversationRepository.findOneOrFail(
        { ...scope, id },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (title !== undefined) {
        thread.title = title;
      }
      if (metadata !== undefined) {
        thread.metadata = metadata;
      }
      thread.updatedAt = new Date();
      return thread.toThread();
    });
  }

  override async deleteThread({ threadId }: { threadId: string }) {
    const scope = await this.scope();
    await this.em.transactional(async (em) => {
      const thread = await this.agentConversationRepository.findOne(
        { ...scope, id: threadId },
        { fields: ['id'], lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (thread) {
        em.remove(thread);
      }
    });
  }

  override async listThreads({
    filter,
    orderBy,
    page = 0,
    perPage = 100,
  }: StorageListThreadsInput): Promise<StorageListThreadsOutput> {
    const scope = await this.scope(filter?.resourceId);
    const { field, direction } = this.parseOrderBy(orderBy, 'DESC');
    const where: FilterQuery<AgentConversation> = {
      ...scope,
      ...(filter?.metadata && {
        [raw(
          (alias) => `${alias}.metadata @> ?::jsonb`,
          [JSON.stringify(filter.metadata)],
        )]: [],
      }),
    };
    const [threads, total] =
      await this.agentConversationRepository.findAndCount(where, {
        orderBy: { [field]: direction, id: direction },
        ...(perPage !== false && { limit: perPage, offset: page * perPage }),
      });
    return {
      threads: threads.map((thread) => thread.toThread()),
      total,
      page,
      perPage,
      hasMore: perPage !== false && (page + 1) * perPage < total,
    };
  }

  override async listMessages({
    threadId,
    resourceId,
    orderBy,
    filter,
    include,
    page = 0,
    perPage = 40,
    includeTotal = true,
  }: StorageListMessagesInput): Promise<StorageListMessagesOutput> {
    if (include?.length) {
      throw new Error('Semantic recall is disabled for workspace agent memory');
    }

    const scope = await this.scope(resourceId);
    const { direction } = this.parseOrderBy(orderBy, 'DESC');
    const { start, end, startExclusive, endExclusive } =
      filter?.dateRange ?? {};
    const where: FilterQuery<AgentMessage> = {
      workspace: scope.workspace,
      conversation: { ...scope, id: threadId },
      ...((start ?? end) && {
        createdAt: {
          ...(start && { [startExclusive ? '$gt' : '$gte']: start }),
          ...(end && { [endExclusive ? '$lt' : '$lte']: end }),
        },
      }),
      ...(filter?.metadata && {
        [raw(
          (alias) => `(${alias}.content -> 'metadata') @> ?::jsonb`,
          [JSON.stringify(filter.metadata)],
        )]: [],
      }),
    };
    const offset = perPage === false ? 0 : page * perPage;
    const options = {
      orderBy: { createdAt: direction, id: direction },
      ...(perPage !== false && {
        offset,
        limit: perPage + (includeTotal ? 0 : 1),
      }),
    };
    const [rows, total] =
      includeTotal && perPage !== false
        ? await this.agentMessageRepository.findAndCount(where, options)
        : [await this.agentMessageRepository.find(where, options), undefined];
    return {
      messages: (perPage === false ? rows : rows.slice(0, perPage)).map((row) =>
        row.toMessage(scope.resourceId),
      ),
      total: total ?? (perPage === false ? rows.length : 0),
      page,
      perPage,
      hasMore:
        perPage !== false &&
        (total === undefined
          ? rows.length > perPage
          : offset + perPage < total),
    };
  }

  override async listMessagesById({ messageIds }: { messageIds: string[] }) {
    const scope = await this.scope();
    const rows = await this.agentMessageRepository.find({
      id: { $in: messageIds },
      workspace: scope.workspace,
      conversation: scope,
    });
    return { messages: rows.map((row) => row.toMessage(scope.resourceId)) };
  }

  override async saveMessages({ messages }: { messages: MastraDBMessage[] }) {
    const scope = await this.scope();
    return await this.em.transactional(async () => {
      const grouped = new Map<string, MastraDBMessage[]>();
      for (const message of messages) {
        this.assertResourceId(scope.resourceId, message.resourceId);
        if (!message.threadId) {
          throw new Error('Conversation ID is required');
        }
        const batch = grouped.get(message.threadId) ?? [];
        batch.push(message);
        grouped.set(message.threadId, batch);
      }
      const saved: MastraDBMessage[] = [];
      for (const threadId of [...grouped.keys()].sort()) {
        const conversation =
          await this.agentConversationRepository.findOneOrFail(
            { ...scope, id: threadId },
            { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
          );
        const batch = grouped.get(threadId) ?? [];
        const rows = await this.agentMessageRepository.find(
          {
            id: { $in: batch.map(({ id }) => id) },
            workspace: scope.workspace,
            conversation: { ...scope, id: threadId },
          },
          { refresh: true },
        );
        const byId = new Map(rows.map((row) => [row.id, row]));
        for (const { id, createdAt, content, role, type } of batch) {
          const row =
            byId.get(id) ??
            this.agentMessageRepository.create({
              id,
              workspace: conversation.workspace,
              conversation,
              createdAt,
              content,
              role,
              type,
            });
          row.content = content;
          row.role = role;
          row.type = type;
          row.visible = row.toPublicParts().length > 0;
          byId.set(id, row);
        }
        conversation.updatedAt = new Date();
        saved.push(
          ...[...byId.values()].map((row) => row.toMessage(scope.resourceId)),
        );
      }
      return { messages: saved };
    });
  }

  override async updateMessages({
    messages,
  }: Parameters<MemoryStorage['updateMessages']>[0]) {
    const scope = await this.scope();
    return await this.em.transactional(async () => {
      const rows = await this.agentMessageRepository.find(
        {
          id: { $in: messages.map(({ id }) => id) },
          workspace: scope.workspace,
          conversation: scope,
        },
        {
          refresh: true,
          orderBy: { id: 'ASC' },
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      const updates = new Map(messages.map((message) => [message.id, message]));
      for (const row of rows) {
        const update = updates.get(row.id);
        if (!update) {
          continue;
        }
        this.assertResourceId(scope.resourceId, update.resourceId);
        if (update.threadId && update.threadId !== row.conversation.id) {
          throw new Error('Messages must stay in their original conversation');
        }
        if (update.role !== undefined) {
          row.role = update.role;
        }
        if (update.type !== undefined) {
          row.type = update.type;
        }
        if (update.content) {
          row.content = {
            ...row.content,
            ...update.content,
            ...(update.content.metadata && {
              metadata: { ...row.content.metadata, ...update.content.metadata },
            }),
          };
        }
        row.visible = row.toPublicParts().length > 0;
      }
      return rows.map((row) => row.toMessage(scope.resourceId));
    });
  }

  override async deleteMessages(messageIds: string[]) {
    const scope = await this.scope();
    await this.em.transactional(async (em) => {
      const messages = await this.agentMessageRepository.find(
        {
          id: { $in: messageIds },
          workspace: scope.workspace,
          conversation: scope,
        },
        {
          fields: ['id'],
          orderBy: { id: 'asc' },
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      em.remove(messages);
    });
  }

  override async getResourceById({ resourceId }: { resourceId: string }) {
    const memory = await this.agentMemoryRepository.findOne({
      ...getAgentMemoryOwner(),
      id: resourceId,
    });
    return memory?.toResource() ?? null;
  }

  override async saveResource({ resource }: { resource: StorageResourceType }) {
    return await this.writeResource(resource.id, (memory) => {
      memory.workingMemory = resource.workingMemory;
      memory.metadata = resource.metadata;
    });
  }

  override async updateResource({
    resourceId,
    workingMemory,
    metadata,
  }: Parameters<MemoryStorage['updateResource']>[0]) {
    return await this.writeResource(resourceId, (memory) => {
      if (workingMemory !== undefined) {
        memory.workingMemory = workingMemory;
      }
      if (metadata !== undefined) {
        memory.metadata = { ...memory.metadata, ...metadata };
      }
    });
  }

  override async mergeResourceWorkingMemory({
    resourceId,
    merge,
  }: Parameters<MemoryStorage['mergeResourceWorkingMemory']>[0]) {
    return await this.writeResource(resourceId, (memory) => {
      memory.workingMemory = merge(memory.workingMemory ?? undefined);
    });
  }

  override dangerouslyClearAll(): Promise<void> {
    return Promise.reject(
      new Error('Bulk clearing workspace agent memory is disabled'),
    );
  }

  private async scope(resourceId?: string) {
    const { workspace, resourceId: ownedId } = await this.findResourceScope();
    if (!ownedId) {
      throw new NotFoundException('Agent memory resource not found');
    }
    this.assertResourceId(ownedId, resourceId);
    return { workspace, resourceId: ownedId };
  }

  private assertResourceId(ownedId: string, resourceId?: string) {
    if (resourceId !== undefined && resourceId !== ownedId) {
      throw new ForbiddenException(
        'Conversation owner does not match the request',
      );
    }
  }

  private async writeResource(
    resourceId: string,
    update: (memory: AgentMemory) => void,
  ) {
    const owner = getAgentMemoryOwner();
    return await this.em.transactional(async () => {
      const memory = await this.agentMemoryRepository.findOneOrFail(
        { ...owner, id: resourceId },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      update(memory);
      memory.updatedAt = new Date();
      return memory.toResource();
    });
  }
}
