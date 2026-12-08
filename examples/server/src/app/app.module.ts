import { CommandModule } from '@nest-boot/command';
import { ConfigModule } from '@nest-boot/config';
import { CustomFieldModule } from '@nest-boot/custom-field';
import { FileModule } from '@nest-boot/file';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLLoggerModule } from '@nest-boot/graphql-logger';
import { JwtModule } from '@nest-boot/jwt';
import { MetricsModule } from '@nest-boot/metrics';
import { QueueModule } from '@nest-boot/queue';
import { RequestContextModule } from '@nest-boot/request-context';
import { ScheduleModule } from '@nest-boot/schedule';
import { ValidatorModule } from '@nest-boot/validator';
import { Module } from '@nestjs/common';

import { AgentModule } from '@/app/agent/agent.module.js';
import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { CommentModule } from '@/app/comment/comment.module.js';
import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { AuthDynamicModule } from '@/app/modules/auth.module.js';
import { DatabaseDynamicModule } from '@/app/modules/database.module.js';
import { GraphQLRateLimitDynamicModule } from '@/app/modules/graphql-rate-limit.module.js';
import { LoggerDynamicModule } from '@/app/modules/logger.module.js';
import { MastraDynamicModule } from '@/app/modules/mastra.module.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { WorkflowStateModule } from '@/app/workflow-state/workflow-state.module.js';

/** 服务端根模块。 */
@Module({
  imports: [
    CommandModule,
    ConfigModule,
    RequestContextModule,
    LoggerDynamicModule,
    DatabaseDynamicModule,
    AuthDynamicModule,
    CustomFieldModule,
    FileModule,
    GraphQLModule,
    GraphQLLoggerModule,
    GraphQLRateLimitDynamicModule,
    JwtModule,
    MetricsModule,
    MastraDynamicModule,
    QueueModule,
    ScheduleModule,
    ValidatorModule,
    FileMarkdownModule,
    WorkflowStateModule,
    ProjectModule,
    IssueModule,
    IssueLabelModule,
    CommentModule,
    AgentSkillModule,
    AgentModule,
  ],
})
export class AppModule {}
