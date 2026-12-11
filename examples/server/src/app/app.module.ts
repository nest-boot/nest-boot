import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { AuthModule } from '@nest-boot/auth';
import { ConfigModule, ConfigService } from '@nest-boot/config';
import { CustomViewModule } from '@nest-boot/custom-view';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule, WorkspaceFileConnection } from '@nest-boot/file';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLLoggerModule } from '@nest-boot/graphql-logger';
import { GraphQLRateLimitModule } from '@nest-boot/graphql-rate-limit';
import { HealthCheckModule } from '@nest-boot/health-check';
import { JwtModule } from '@nest-boot/jwt';
import { LoggerModule } from '@nest-boot/logger';
import { MastraModule } from '@nest-boot/mastra';
import { MetricsModule } from '@nest-boot/metrics';
import { QueueModule } from '@nest-boot/queue';
import { RequestContextModule } from '@nest-boot/request-context';
import { ScheduleModule } from '@nest-boot/schedule';
import { ValidatorModule } from '@nest-boot/validator';
import { Module } from '@nestjs/common';

import { AgentModule } from '@/app/agent/agent.module.js';
import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { CommentModule } from '@/app/comment/comment.module.js';
import { createAuthOptions } from '@/app/common/utils/create-auth-options.util.js';
import { createSessionContext } from '@/app/common/utils/create-session-context.util.js';
import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { IssueStatusModule } from '@/app/issue-status/issue-status.module.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { ProjectLabelModule } from '@/app/project-label/project-label.module.js';

export const JWKS_PATH = '/.well-known/jwks.json';

/** Root application composition module for the example server. */
@Module({
  imports: [
    ConfigModule.forRoot(),
    RequestContextModule,
    LoggerModule.forRoot(),
    DatabaseModule.forRoot({
      driver: PostgreSqlDriver,
      entities: [],
      session: createSessionContext,
    }),
    AuthModule.forRootAsync({
      features: {
        workspace: true,
        admin: true,
        apiKey: { enabled: true, user: true, workspace: true, system: true },
      },
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: createAuthOptions,
    }),
    FileModule.forRoot(),
    CustomViewModule.forFeature([WorkspaceFileConnection]),
    GraphQLModule.forRoot(),
    GraphQLLoggerModule.forRoot(),
    GraphQLRateLimitModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get<string>('NODE_ENV') === 'testing'
          ? { maximumAvailable: 100_000 }
          : {},
    }),
    HealthCheckModule.forRoot(),
    JwtModule.forRoot({ path: JWKS_PATH }),
    MetricsModule.forRoot(),
    MastraModule.forRoot(),
    QueueModule.forRoot(),
    ScheduleModule.forRoot(),
    ValidatorModule.forRoot(),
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
