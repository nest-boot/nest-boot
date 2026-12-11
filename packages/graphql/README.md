# @nest-boot/graphql

Apollo-backed `GraphQLModule`, field complexity defaults, standard GraphQL error classes, and synchronous resolver configuration helpers for Nest Boot applications.

## Calendar Dates

Use `@Field(() => GraphQLDate, { description: "The planned start date." })` to expose a date-only field. The GraphQL `Date` scalar accepts and returns valid `YYYY-MM-DD` strings. `calendarDateSchema` validates the same format in Zod inputs and non-GraphQL callers.

## `configureResolver`

Use `configureResolver(BaseResolver, { decorators })` inside `ConfigurableModuleBuilder.setExtras()` when a GraphQL extension module configures class `decorators` (including `@Public()`, `@SkipThrottle()`, `@UseGuards()`, `@UseInterceptors()`, `@UsePipes()`, and `@UseFilters()`) synchronously before NestJS scans module metadata:

```ts
import { ConfigurableModuleBuilder } from "@nest-boot/common";
import {
  configureResolver,
  type ConfigureResolverOptions,
} from "@nest-boot/graphql";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<UploadModuleOptions>()
    .setClassMethodName("forRoot")
    .setExtras<Required<ConfigureResolverOptions>>(
      { decorators: [] },
      (definition, { decorators }) => ({
        ...definition,
        providers: [
          ...(definition.providers ?? []),
          {
            provide: UploadResolver,
            useClass: configureResolver(UploadResolver, { decorators }),
          },
        ],
        exports: [...(definition.exports ?? []), UploadResolver],
      }),
    )
    .build();
```

When `decorators` is omitted or empty, `configureResolver` returns `BaseResolver` unchanged. Otherwise, it creates an isolated subclass with the given decorators applied at module definition time so both `forRoot({ decorators })` and `forRootAsync({ decorators, useFactory: ... })` register standard NestJS resolver classes.

Note that Nest GraphQL runs guards, interceptors, and exception filters (`@UseGuards()`, `@UseInterceptors()`, and `@UseFilters()`) on root `@Query()`, `@Mutation()`, and `@Subscription()` handlers by default (`@UsePipes()` runs automatically during `@Args()` resolution); to also run guards, interceptors, or filters on nested `@ResolveField()` handlers, enable `fieldResolverEnhancers` (for example, `fieldResolverEnhancers: ["guards"]`) in your `GraphQLModule` options.
