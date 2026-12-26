import { Body, Controller, Post, Res } from '@nestjs/common';
import { pipeUIMessageStreamToResponse } from 'ai';
import type { Response } from 'express';
import { v7 as uuidv7 } from 'uuid';

import { WorkspaceAgent } from '../agents/workspace.agent.js';
import { AgentChatDto } from '../dtos/agent-chat.dto.js';
import { AgentConversationService } from '../services/agent-conversation.service.js';

@Controller('agent')
export class AgentController {
  constructor(
    private readonly workspaceAgent: WorkspaceAgent,
    private readonly agentConversationService: AgentConversationService,
  ) {}

  @Post('chat')
  async chat(
    @Body() input: AgentChatDto,
    @Res() response: Response,
  ): Promise<void> {
    const message = input.messages[0];
    const memory = await this.agentConversationService.open(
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
        { ...message, id: uuidv7() },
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
