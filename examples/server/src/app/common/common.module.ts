import { CommandModule } from '@nest-boot/command';
import { CryptModule } from '@nest-boot/crypt';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { GraphQLLoggerModule } from '@nest-boot/graphql-logger';
import { HashModule } from '@nest-boot/hash';
import { HealthCheckModule } from '@nest-boot/health-check';
import { JwtModule } from '@nest-boot/jwt';
import { MailerModule } from '@nest-boot/mailer';
import { MetricsModule } from '@nest-boot/metrics';
import { QueueModule } from '@nest-boot/queue';
import { RequestContextModule } from '@nest-boot/request-context';
import { StorageGraphQLModule } from '@nest-boot/storage-graphql';
import { Global, Module } from '@nestjs/common';

import { AuthDynamicModule } from './modules/auth.module.js';
import { ConfigDynamicModule } from './modules/config.module.js';
import { CustomFieldDynamicModule } from './modules/custom-field.module.js';
import { DatabaseDynamicModule } from './modules/database.module.js';
import { GraphQLRateLimitDynamicModule } from './modules/graphql-rate-limit.module.js';
import { LoggerDynamicModule } from './modules/logger.module.js';
import { MastraDynamicModule } from './modules/mastra.module.js';
import { ScheduleDynamicModule } from './modules/schedule.module.js';
import { StorageDynamicModule } from './modules/storage.module.js';
import { CustomFieldRetentionScheduler } from './schedulers/custom-field-retention.scheduler.js';

/** 服务端公共基础设施模块。 */
@Global()
@Module({
  providers: [CustomFieldRetentionScheduler],
  imports: [
    CommandModule,
    RequestContextModule,
    ConfigDynamicModule,
    CryptModule,
    HashModule,
    MailerModule,
    DatabaseDynamicModule,
    HealthCheckModule,
    GraphQLModule,
    GraphQLConnectionModule,
    GraphQLLoggerModule,
    GraphQLRateLimitDynamicModule,
    LoggerDynamicModule,
    MetricsModule,
    QueueModule,
    ScheduleDynamicModule,
    AuthDynamicModule,
    CustomFieldDynamicModule,
    JwtModule,
    MastraDynamicModule,
    StorageDynamicModule,
    StorageGraphQLModule,
  ],
})
export class CommonModule {}
