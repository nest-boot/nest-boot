import { ApiKey, UserApiKeyEntity } from '@nest-boot/auth';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import { RequestContext } from '@nest-boot/request-context';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v7 as uuidv7 } from 'uuid';

import { WorkspaceAgent } from '../agents/workspace.agent.js';
import { AgentConversationConnection } from '../dtos/agent-conversation.connection.js';
import type { AgentConversationConnectionArgs } from '../dtos/agent-conversation-connection.args.js';
import { AgentMessageConnection } from '../dtos/agent-message.connection.js';
import type { AgentMessageConnectionArgs } from '../dtos/agent-message-connection.args.js';
import type { AgentConversation } from '../entities/agent-conversation.entity.js';
import type { AgentMessage } from '../entities/agent-message.entity.js';
import { MikroORMMemoryStorage } from '../storage/mikro-orm-memory-storage.js';
import { WorkspaceMemoryService } from './workspace-memory.service.js';

@Injectable()
export class AgentConversationService {
  constructor(
    private readonly cm: ConnectionManager,
    private readonly mikroORMMemoryStorage: MikroORMMemoryStorage,
    private readonly workspaceMemoryService: WorkspaceMemoryService,
    private readonly workspaceAgent: WorkspaceAgent,
  ) {}

  async list(args: AgentConversationConnectionArgs) {
    const scope = await this.conversationScope();
    return await this.cm.find<AgentConversation>(
      AgentConversationConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'updatedAt',
          direction: OrderDirection.DESC,
        },
      },
      { where: scope },
    );
  }

  async get(id: string) {
    await this.requireAccess();
    return await this.workspaceMemoryService.getThreadById({ threadId: id });
  }

  async create() {
    await this.requireAccess();
    return await this.createThread();
  }

  async messages(id: string, args: AgentMessageConnectionArgs) {
    const scope = await this.conversationScope();
    return await this.cm.find<AgentMessage>(
      AgentMessageConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'createdAt',
          direction: OrderDirection.ASC,
        },
      },
      {
        where: {
          workspace: scope.workspace,
          conversation: { ...scope, id },
          visible: true,
        },
      },
    );
  }

  async open(message: string, threadId?: string) {
    await this.requireAccess();
    const title = message.replace(/\s+/g, ' ').slice(0, 80);
    if (!threadId) {
      const created = await this.createThread(title);
      return { resource: created.resourceId, thread: created.id };
    }
    const thread = await this.workspaceMemoryService.getThreadById({
      threadId,
    });
    if (!thread) {
      throw new NotFoundException('Conversation not found');
    }
    if (!thread.title) {
      await this.workspaceMemoryService.saveThread({
        thread: { ...thread, title },
      });
    }
    return { resource: thread.resourceId, thread: thread.id };
  }

  private async createThread(title?: string) {
    const resourceId = await this.mikroORMMemoryStorage.ensureResourceId();
    return await this.workspaceMemoryService.createThread({
      threadId: uuidv7(),
      resourceId,
      title,
    });
  }

  private async conversationScope() {
    await this.requireAccess();
    const { workspace, resourceId } =
      await this.mikroORMMemoryStorage.findResourceScope();
    return { workspace, resourceId: resourceId ?? { $in: [] } };
  }

  private async requireAccess() {
    const key = RequestContext.get(ApiKey);
    if (
      (key && !(key instanceof UserApiKeyEntity)) ||
      Object.keys(await this.workspaceAgent.listTools()).length === 0
    ) {
      throw new ForbiddenException('Workspace assistant access is required');
    }
  }
}
