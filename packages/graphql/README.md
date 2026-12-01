# @nest-boot/graphql

Apollo-backed `GraphQLModule`, field complexity defaults, standard GraphQL error classes, and dynamic resolver helpers for Nest Boot applications.

## Mixin inheritance

Importing `@nest-boot/graphql` enables mixin field inheritance for Nest code-first schemas in the process. Types declared with decorators from either package participate. The schema builder collects GraphQL fields from undecorated intermediate classes and respects the type categories and modules selected for that schema. Native mapped-type helpers such as `PickType` use the same decorators.

## Dynamic Resolvers

Use `withDynamicResolver` (or the lower-level `createDynamicResolver`) when a GraphQL extension module configures class `decorators` (including `@Public()`, `@Can()`, `@SkipThrottle()`, `@UseGuards()`, `@UseInterceptors()`, `@UsePipes()`, and `@UseFilters()`) dynamically via synchronous or asynchronous module options:

```ts
import { withDynamicResolver } from "@nest-boot/graphql";

return withDynamicResolver(super.forRootAsync(options), UploadResolver, {
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (moduleOptions: UploadModuleOptions) => ({
    decorators: moduleOptions.decorators,
  }),
});
```

When declaring a static `@Module()` directly on a `ConfigurableModuleBuilder` subclass so applications can either import the module directly (`imports: [UploadGraphQLModule]`) or call `forRoot(options)` / `forRootAsync(options)`, use `createDynamicResolver` with an optional `MODULE_OPTIONS_TOKEN`:

```ts
import { createDynamicResolver } from "@nest-boot/graphql";
import { Module } from "@nestjs/common";

const uploadResolver = createDynamicResolver(UploadResolver, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: UploadModuleOptions) => ({
    decorators: options?.decorators,
  }),
});

@Module({
  providers: [
    { provide: UploadResolver, useClass: uploadResolver.resolver },
    uploadResolver.provider,
  ],
})
export class UploadGraphQLModule extends ConfigurableModuleClass {}
```

Note that Nest GraphQL runs guards, interceptors, and exception filters (`@UseGuards()`, `@UseInterceptors()`, and `@UseFilters()`) on root `@Query()`, `@Mutation()`, and `@Subscription()` handlers by default (`@UsePipes()` runs automatically during `@Args()` resolution); to also run guards, interceptors, or filters on nested `@ResolveField()` handlers, enable `fieldResolverEnhancers` (for example, `fieldResolverEnhancers: ["guards"]`) in your `GraphQLModule` options.
