import { randomUUID } from 'node:crypto';

import { ApiKey, type ApiKeyRecord, User } from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { WorkspaceAgent } from '../agents/workspace.agent.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import { toAgentHistory } from '../utils/to-agent-history.util.js';
import { WorkspaceMemoryService } from './workspace-memory.service.js';

@Injectable()
export class AgentThreadService {
  constructor(
    private readonly workspaceMemoryService: WorkspaceMemoryService,
    private readonly workspaceAgent: WorkspaceAgent,
  ) {}

  async list(page: number) {
    const { threads, hasMore } = await this.workspaceMemoryService.listThreads({
      filter: { resourceId: await this.resourceId() },
      orderBy: { field: 'updatedAt', direction: 'DESC' },
      page,
      perPage: 20,
    });
    return {
      threads: threads.map(({ id, title }) => ({ id, title: title ?? null })),
      hasMore,
    };
  }

  async create() {
    const thread = await this.workspaceMemoryService.createThread({
      threadId: randomUUID(),
      resourceId: await this.resourceId(),
    });
    return { id: thread.id, title: thread.title ?? null };
  }

  async messages(threadId: string, page: number) {
    const resourceId = await this.resourceId();
    await this.getOwnedThread(threadId, resourceId);
    const { messages, hasMore } = await this.workspaceMemoryService.recall({
      threadId,
      resourceId,
      orderBy: { field: 'createdAt', direction: 'DESC' },
      page,
      perPage: 40,
      hideSignals: true,
      includeTotal: false,
    });
    return { messages: toAgentHistory(messages.toReversed()), hasMore };
  }

  async open(message: string, threadId?: string) {
    const resource = await this.resourceId();
    const title = message.replace(/\s+/g, ' ').slice(0, 80);
    if (!threadId) {
      const created = await this.workspaceMemoryService.createThread({
        threadId: randomUUID(),
        resourceId: resource,
        title,
      });
      return { resource, thread: created.id };
    }
    const thread = await this.getOwnedThread(threadId, resource);
    if (!thread.title) {
      await this.workspaceMemoryService.saveThread({
        thread: { ...thread, title },
      });
    }
    return { resource, thread: thread.id };
  }

  private async resourceId(): Promise<string> {
    const { id } = getAgentWorkspace();
    if (Object.keys(await this.workspaceAgent.listTools()).length === 0) {
      throw new ForbiddenException('Workspace assistant access is required');
    }
    const key = RequestContext.get<ApiKeyRecord>(ApiKey);
    if (key) {
      return `workspace:${id}:api-key:${key.id}`;
    }
    const user = RequestContext.get(User);
    if (user) {
      return `workspace:${id}:user:${user.id}`;
    }
    throw new ForbiddenException(
      'An authenticated assistant owner is required',
    );
  }

  private async getOwnedThread(threadId: string, resourceId: string) {
    const thread = await this.workspaceMemoryService.getThreadById({
      threadId,
    });
    if (thread?.resourceId !== resourceId) {
      throw new NotFoundException('Conversation not found');
    }
    return thread;
  }
}
