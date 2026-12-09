# @nest-boot/graphql

Apollo-backed `GraphQLModule`, field complexity defaults, standard GraphQL error classes, and dynamic resolver helpers for Nest Boot applications.

## Calendar Dates

Use `@Field(() => GraphQLDate, { description: "The planned start date." })` to expose a date-only field. The GraphQL `Date` scalar accepts and returns valid `YYYY-MM-DD` strings. `calendarDateSchema` validates the same format in Zod inputs and non-GraphQL callers.

## Dynamic Resolvers

Use `withDynamicResolver` (or the lower-level `createDynamicResolver`) when a GraphQL extension module configures class `decorators` (including `@Public()`, `@SkipThrottle()`, `@UseGuards()`, `@UseInterceptors()`, `@UsePipes()`, and `@UseFilters()`) dynamically via synchronous or asynchronous module options:

```ts
import { withDynamicResolver } from "@nest-boot/graphql";

return withDynamicResolver(super.forRootAsync(options), UploadResolver, {
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (moduleOptions: UploadModuleOptions) => ({
    decorators: moduleOptions.decorators,
  }),
});
```

When declaring a static `@Module()` on a `@nest-boot/common` `ConfigurableModuleBuilder` subclass so applications can either import the module directly (`imports: [UploadGraphQLModule]`) or call `forRoot(options)` / `forRootAsync(options)` once at the application root, place `createDynamicResolver` on a singleton `UploadGraphQLCoreModule`:

```ts
import { createDynamicResolver } from "@nest-boot/graphql";
import { Module } from "@nestjs/common";

const uploadResolver = createDynamicResolver(UploadResolver, {
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (options: UploadModuleOptions) => ({
    decorators: options.decorators,
  }),
});

@Module({
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: UploadModuleOptions): UploadModuleOptions => ({
        decorators: options?.decorators ?? [],
      }),
    },
    { provide: UploadResolver, useClass: uploadResolver.resolver },
    uploadResolver.provider,
  ],
})
export class UploadGraphQLCoreModule {}

@Module({
  imports: [UploadGraphQLCoreModule],
  exports: [UploadGraphQLCoreModule],
})
export class UploadGraphQLModule extends ConfigurableModuleClass {}
```

Note that Nest GraphQL runs guards, interceptors, and exception filters (`@UseGuards()`, `@UseInterceptors()`, and `@UseFilters()`) on root `@Query()`, `@Mutation()`, and `@Subscription()` handlers by default (`@UsePipes()` runs automatically during `@Args()` resolution); to also run guards, interceptors, or filters on nested `@ResolveField()` handlers, enable `fieldResolverEnhancers` (for example, `fieldResolverEnhancers: ["guards"]`) in your `GraphQLModule` options.
