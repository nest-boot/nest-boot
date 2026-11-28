import { randomUUID } from 'node:crypto';

import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { pipeUIMessageStreamToResponse } from 'ai';
import type { Response } from 'express';

import { WorkspaceAgent } from '../agents/workspace.agent.js';
import { AgentChatDto } from '../dtos/agent-chat.dto.js';
import { AgentThreadPageDto } from '../dtos/agent-thread-page.dto.js';
import { AgentThreadService } from '../services/agent-thread.service.js';

@Controller('agent')
export class AgentController {
  constructor(
    private readonly workspaceAgent: WorkspaceAgent,
    private readonly agentThreadService: AgentThreadService,
  ) {}

  @Get('threads')
  @Header('Cache-Control', 'no-store')
  async listThreads(@Query() { page }: AgentThreadPageDto) {
    return await this.agentThreadService.list(page);
  }

  @Post('threads')
  async createThread() {
    return await this.agentThreadService.create();
  }

  @Get('threads/:threadId/messages')
  @Header('Cache-Control', 'no-store')
  async getMessages(
    @Param('threadId', ParseUUIDPipe) threadId: string,
    @Query() { page }: AgentThreadPageDto,
  ) {
    return await this.agentThreadService.messages(threadId, page);
  }

  @Post('chat')
  async chat(
    @Body() input: AgentChatDto,
    @Res() response: Response,
  ): Promise<void> {
    const message = input.messages[0];
    const memory = await this.agentThreadService.open(
      message.parts[0].text,
      input.memory?.thread,
    );
    const disconnect = new AbortController();
    const onClose = () => {
      if (!response.writableFinished) {
        disconnect.abort();
      }
    };
    response.once('close', onClose);
    try {
      const stream = await this.workspaceAgent.streamChat(
        { ...message, id: randomUUID() },
        memory,
        AbortSignal.any([disconnect.signal, AbortSignal.timeout(60_000)]),
      );
      if (disconnect.signal.aborted) {
        await stream.cancel();
        return;
      }
      await pipeUIMessageStreamToResponse({
        response,
        stream,
        headers: {
          'X-Accel-Buffering': 'no',
          'X-Agent-Thread-Id': memory.thread,
        },
      });
    } catch (error) {
      if (!disconnect.signal.aborted) {
        throw error;
      }
    } finally {
      response.off('close', onClose);
    }
  }
}
