import { AuthGuard } from '@nest-boot/auth';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { AgentModule } from '@/app/agent/agent.module.js';
import { CommentModule } from '@/app/comment/comment.module.js';
import { CommonModule } from '@/app/common/common.module.js';
import { FileModule } from '@/app/file/file.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { ProjectModule } from '@/app/project/project.module.js';

/** 服务端根模块。 */
@Module({
  imports: [
    CommonModule,
    FileModule,
    ProjectModule,
    IssueModule,
    IssueLabelModule,
    CommentModule,
    AgentModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useExisting: AuthGuard,
    },
  ],
})
export class AppModule {}
