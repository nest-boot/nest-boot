import { AuthWorkspace, PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';

import { WritingAgent } from '../agents/writing.agent.js';
import { WritingDto, writingLimits } from '../dtos/writing.dto.js';
import { AgentConversationService } from '../services/agent-conversation.service.js';
import { pipeAgentStream } from '../utils/pipe-agent-stream.util.js';

@Controller()
export class WritingController {
  constructor(
    private readonly agentConversationService: AgentConversationService,
    private readonly writingAgent: WritingAgent,
  ) {}

  @Post('issues/writing')
  @PreAuthorize('update', Issue)
  async issueWriting(
    @AuthWorkspace() workspace: Workspace | null,
    @Body() input: WritingDto,
    @Res() response: Response,
  ) {
    await this.write(workspace, input, response, writingLimits.issue);
  }

  @Post('projects/writing')
  @PreAuthorize('update', Project)
  async projectWriting(
    @AuthWorkspace() workspace: Workspace | null,
    @Body() input: WritingDto,
    @Res() response: Response,
  ) {
    await this.write(workspace, input, response, writingLimits.project);
  }

  private async write(
    workspace: Workspace | null,
    input: WritingDto,
    response: Response,
    maxLength: number,
  ) {
    requireWorkspace(workspace);
    if (input.text.length > maxLength) {
      throw new BadRequestException('Selected text is too long');
    }
    await this.agentConversationService.requireAccess();
    await pipeAgentStream(
      response,
      (signal) => this.writingAgent.streamWriting(input, maxLength, signal),
      30_000,
    );
  }
}
