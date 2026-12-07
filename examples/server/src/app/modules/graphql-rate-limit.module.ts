import { ConfigModule, ConfigService } from '@nest-boot/config';
import { GraphQLRateLimitModule } from '@nest-boot/graphql-rate-limit';

export const GraphQLRateLimitDynamicModule =
  GraphQLRateLimitModule.forRootAsync({
    imports: [ConfigModule],
    inject: [ConfigService],
    useFactory: (configService: ConfigService) =>
      // Test workers can share the loopback or preview proxy IP and its rate limit bucket.
      configService.get<string>('NODE_ENV') === 'testing'
        ? { maximumAvailable: 100_000 }
        : {},
  });
