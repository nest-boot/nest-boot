import { Body, Controller, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { v7 as uuidv7 } from 'uuid';

import { MainAgent } from '../agents/main.agent.js';
import { AgentChatDto } from '../dtos/agent-chat.dto.js';
import { AgentConversationService } from '../services/agent-conversation.service.js';
import { pipeAgentStream } from '../utils/pipe-agent-stream.util.js';

@Controller('agent')
export class AgentController {
  constructor(
    private readonly mainAgent: MainAgent,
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
    await pipeAgentStream(
      response,
      (signal) =>
        this.mainAgent.streamChat({ ...message, id: uuidv7() }, memory, signal),
      60_000,
      { 'X-Agent-Thread-Id': memory.thread },
    );
  }
}
