import { GraphQLRateLimitModule } from '@nest-boot/graphql-rate-limit';

export const GraphQLRateLimitDynamicModule = GraphQLRateLimitModule.forRoot(
  // Browser workers share the preview proxy's IP and its rate limit bucket.
  process.env.NODE_ENV === 'testing' &&
    process.env.EXAMPLE_BROWSER_E2E === 'true'
    ? { maximumAvailable: 100_000 }
    : {},
);
