import { CommandModule } from '@nest-boot/command';
import { ConfigModule } from '@nest-boot/config';
import { CustomFieldModule } from '@nest-boot/custom-field';
import { FileModule } from '@nest-boot/file';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLLoggerModule } from '@nest-boot/graphql-logger';
import { JwtModule } from '@nest-boot/jwt';
import { LoggerModule } from '@nest-boot/logger';
import { MastraModule } from '@nest-boot/mastra';
import { MetricsModule } from '@nest-boot/metrics';
import { QueueModule } from '@nest-boot/queue';
import { RequestContextModule } from '@nest-boot/request-context';
import { ScheduleModule } from '@nest-boot/schedule';
import { TemporaryDirectoryModule } from '@nest-boot/temporary-directory';
import { ValidatorModule } from '@nest-boot/validator';
import { Module } from '@nestjs/common';

import { AgentModule } from '@/app/agent/agent.module.js';
import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { CommentModule } from '@/app/comment/comment.module.js';
import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { IssueStatusModule } from '@/app/issue-status/issue-status.module.js';
import { AuthDynamicModule } from '@/app/modules/auth.module.js';
import { DatabaseDynamicModule } from '@/app/modules/database.module.js';
import { GraphQLRateLimitDynamicModule } from '@/app/modules/graphql-rate-limit.module.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { ProjectLabelModule } from '@/app/project-label/project-label.module.js';

/** Root application composition module for the example server. */
@Module({
  imports: [
    CommandModule,
    ConfigModule,
    RequestContextModule,
    TemporaryDirectoryModule.forRoot(),
    LoggerModule,
    DatabaseDynamicModule,
    AuthDynamicModule,
    CustomFieldModule,
    FileModule,
    GraphQLModule,
    GraphQLLoggerModule,
    GraphQLRateLimitDynamicModule,
    JwtModule,
    MetricsModule,
    MastraModule,
    QueueModule,
    ScheduleModule,
    ValidatorModule,
    FileMarkdownModule,
    IssueStatusModule,
    ProjectModule,
    ProjectLabelModule,
    IssueModule,
    IssueLabelModule,
    CommentModule,
    AgentSkillModule,
    AgentModule,
  ],
})
export class AppModule {}
