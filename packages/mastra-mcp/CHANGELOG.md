# @nest-boot/mastra-mcp

## 8.3.1

### Patch Changes

- Updated dependencies [a3e2638]
  - @nest-boot/auth@9.0.0
  - @nest-boot/mastra@8.6.1

## 8.3.0

### Minor Changes

- ba4aa7e: Upgrade to Mastra Core 1.91 and share the application's Mastra packages. Install `@mastra/core`, `@mastra/nestjs` and `@mastra/observability` for the runtime and `@mastra/mcp` for the MCP adapter.
  
  Install `@mastra/pg` for automatic PostgreSQL storage (including the `DATABASE_URL` fallback), `@mastra/clickhouse` for ClickHouse, and both `mastra` and `@mastra/deployer` for Studio. Custom storage skips automatic storage imports.

### Patch Changes

- Updated dependencies [ba4aa7e]
  - @nest-boot/mastra@8.6.0

## 8.2.1

### Patch Changes

- f292f1e: Map credentials to `UserApiKey`, `WorkspaceApiKey` and `SystemApiKey` in one `api_key` table. Direct ORM consumers must create the enabled subtypes and query their mapped relations. The same classes serve as GraphQL output types and CASL subjects. Service results use `ApiKeyRecord<T>` and expose only credential metadata. Narrowing by subtype preserves the omission of hash and search fields.
  
  Use `ApiKeyValidation` in place of `UserApiKeyValidation`, `WorkspaceApiKeyValidation` and `SystemApiKeyValidation`. Call `getWorkspaceApiKeyConnection(workspace, args, member?)` without passing GraphQL resolve info.
  
  Use `ApiKey` as the root. `BaseApiKey` and `ApiKeyRepository` are no longer public exports. For custom ORM registration use `createApiKeySchema(options)` and the enabled subtypes in place of `createBaseApiKeySchema(options)` plus `ApiKey`.
  
  `ApiKey` and API key service records expose a read-only `kind` discriminator. Use it in ORM queries and serialized records. GraphQL keeps `kind` hidden and exposes the concrete type through `__typename`.
  
  Use `kind` to narrow the current API key and access its concrete relation. Remove the generic owner fields, `ApiKeyOwnerMap` and `OwnedApiKey`. Workspace OAuth grants are identified by `clientId`. MCP identifies system keys by `kind === "system_account"`.
- Updated dependencies [f292f1e]
- Updated dependencies [2b41762]
- Updated dependencies [ece8127]
- Updated dependencies [a45635f]
  - @nest-boot/auth@8.13.0

## 8.2.0

### Minor Changes

- 341e185: Align minimum peer versions across Nest Boot packages. Where declared, the new minimums are MikroORM 7.2.13 (core, decorators and SQL), Express 5.3.0, GraphQL.js 17.1.0, ioredis 5.3.2 and Zod 4.2.0. The NestJS adapter for MikroORM keeps its own version range.

### Patch Changes

- Updated dependencies [341e185]
- Updated dependencies [dd003ce]
- Updated dependencies [ab4628f]
- Updated dependencies [250a3c1]
- Updated dependencies [dd003ce]
- Updated dependencies [d06d67c]
- Updated dependencies [dd003ce]
- Updated dependencies [341e185]
  - @nest-boot/auth@8.12.0
  - @nest-boot/mastra@8.5.0
  - @nest-boot/request-context@8.5.0

## 8.1.0

### Minor Changes

- 6b630e6: Install `@nest-boot/mastra-mcp` to expose tools over Streamable HTTP. Pass `MastraMcpModuleOptions` to `MastraMcpModule.forRoot()` or inject selected instances with `forRootAsync()`. The dynamic controller injects a singleton `MastraMcpServerFactory`, which resolves callbacks and checks explicit `@MastraAuthorize` rules on each authorized request. The controller closes each native `MCPServer` after use. Tasks and continuations stay bound to the OAuth client and workspace member across access token refreshes. Install `@nest-boot/request-context` as a peer dependency.
  
  MCP tools receive only the caller’s subject identifier in `authInfo.extra.sub`. Trusted tools can read the current OAuth access token from `authInfo.token`. API key secrets stay private and Mastra omits the token from persisted task context.
  
  With OAuth enabled, the root module automatically registers the controller path as a protected resource with the provider's permissions and token lifetimes.
  
  Use instance arrays or callbacks returning arrays for `tools`, `agents` and `workflows` in `MastraMcpModule`.

### Patch Changes

- Updated dependencies [93c4e7d]
- Updated dependencies [93c4e7d]
- Updated dependencies [fe4bd3f]
- Updated dependencies [265806a]
- Updated dependencies [4839e6c]
- Updated dependencies [35740db]
- Updated dependencies [6bc948c]
- Updated dependencies [3edd3ee]
- Updated dependencies [764007c]
- Updated dependencies [6b630e6]
- Updated dependencies [93e3992]
  - @nest-boot/request-context@8.3.0
  - @nest-boot/auth@8.11.0
  - @nest-boot/mastra@8.4.0
  - @nest-boot/common@8.3.0
