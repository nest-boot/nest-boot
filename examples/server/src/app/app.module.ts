import { AuthGuard } from '@nest-boot/auth';
import { CommandModule } from '@nest-boot/command';
import { ConfigModule } from '@nest-boot/config';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLLoggerModule } from '@nest-boot/graphql-logger';
import { HealthCheckModule } from '@nest-boot/health-check';
import { JwtModule } from '@nest-boot/jwt';
import { MetricsModule } from '@nest-boot/metrics';
import { ScheduleModule } from '@nest-boot/schedule';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { AgentModule } from '@/app/agent/agent.module.js';
import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { CommentModule } from '@/app/comment/comment.module.js';
import { FileModule } from '@/app/file/file.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { AuthDynamicModule } from '@/app/modules/auth.module.js';
import { DatabaseDynamicModule } from '@/app/modules/database.module.js';
import { GraphQLRateLimitDynamicModule } from '@/app/modules/graphql-rate-limit.module.js';
import { LoggerDynamicModule } from '@/app/modules/logger.module.js';
import { MastraDynamicModule } from '@/app/modules/mastra.module.js';
import { StorageDynamicModule } from '@/app/modules/storage.module.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { WorkflowStateModule } from '@/app/workflow-state/workflow-state.module.js';

/** 服务端根模块。 */
@Module({
  imports: [
    CommandModule,
    ConfigModule,
    LoggerDynamicModule,
    DatabaseDynamicModule,
    AuthDynamicModule,
    GraphQLModule,
    GraphQLLoggerModule,
    GraphQLRateLimitDynamicModule,
    HealthCheckModule,
    JwtModule,
    MetricsModule,
    MastraDynamicModule,
    ScheduleModule,
    StorageDynamicModule,
    FileModule,
    WorkflowStateModule,
    ProjectModule,
    IssueModule,
    IssueLabelModule,
    CommentModule,
    AgentSkillModule,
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
