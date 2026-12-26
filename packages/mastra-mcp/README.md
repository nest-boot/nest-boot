# @nest-boot/mastra-mcp

Publish explicitly configured Mastra tools over Streamable HTTP.

## Installation

In an application that already uses `@nest-boot/auth` and `@nest-boot/mastra`, install the MCP adapter.

```bash
pnpm add @nest-boot/mastra-mcp @mastra/mcp
```

## Registration

Register the adapter alongside the existing Mastra root registration in `AppModule`.

```ts
import { MastraModule } from "@nest-boot/mastra";
import { MastraMcpModule } from "@nest-boot/mastra-mcp";
import { Module } from "@nestjs/common";

import { IssueModule } from "@/app/issue/issue.module.js";
import { ListIssuesTool } from "@/app/issue/tools/list-issues.tool.js";

@Module({
  imports: [
    MastraModule.forRoot(),
    MastraMcpModule.forRootAsync({
      imports: [IssueModule],
      inject: [ListIssuesTool],
      useFactory: (listIssues: ListIssuesTool) => ({
        name: "Workspace",
        version: "1.0.0",
        legacy: "stateless",
        tools: [listIssues],
      }),
    }),
  ],
})
export class AppModule {}
```

Pass `MastraMcpModuleOptions` to `forRoot` or return it from the `forRootAsync` factory. As in `BaseAgent`, the fields `tools`, `agents` and `workflows` accept instance arrays or synchronous or asynchronous callbacks returning arrays. The other options follow the SDK. Supply `name`, `version` and `tools`. Use `tools: []` when exposing only agents or workflows. The example sets `legacy: "stateless"` for clients using the older initialization handshake.

`IssueModule` exports `ListIssuesTool` and Nest injects the existing instance. MCP exposes its ID as `list_issues`. Agents and workflows appear as `ask_<id>` and `run_<id>`. Only instances in the arrays are published. Each ID must be unique within its array.

The route is `POST /mcp` under the Nest global prefix. With `app.setGlobalPrefix("api")`, clients connect to `/api/mcp`. Set `path` and `decorators` at registration to customize the dynamic controller. With `forRootAsync`, place both options alongside `useFactory`.

Nest resolves `useFactory` at startup. After the guards and workspace checks pass, the controller calls `MastraMcpServerFactory.create()`. The factory evaluates field callbacks such as `tools: () => [listIssues]` once per request, checks permissions and creates a native `MCPServer`. The controller closes it in `finally`.

Import `MastraMcpModule` directly in a feature module to inject the singleton `MastraMcpServerFactory` without mounting another route. If you call `create()` yourself, close the returned server after use. Set a shared `requestState.key` to resume suspended requests across replicas or restarts. The default key lasts for the lifetime of the factory.

Tools can read `context.mcp?.extra.authInfo`. Its `extra` field contains only `sub`, the workspace member ID or, for system keys, the workspace ID.

Trusted tools can read the current OAuth access token from `authInfo.token`. API key requests supply an empty string. Mastra strips the token when persisting task context. Keep it out of logs, model inputs, requests to other services and tool results.

MCP binds tasks and continuations to the OAuth client ID and workspace member ID, so they survive token refresh. API keys are isolated by key ID and member ID. System keys use the workspace ID in place of a member ID. Use `tasks.authorize` to check additional permissions when reading, updating or cancelling a task.

When you enable `tasks`, the factory shares an in-memory task store across requests in the same process and closes it at shutdown. To look up tasks across replicas or restarts, supply a shared, persistent `tasks.store` and manage its lifecycle in your application.

Each request gets a separate tool list. Both `tools/list` and `tools/call` require explicit `@MastraAuthorize` rules that pass for the caller. For tools generated from `agents` or `workflows`, the adapter checks the original agent or workflow. Enforce permissions in services and in any resource or prompt handlers.

## Authentication

Enable workspaces in `AuthModule`. For OAuth, register `JwtModule.forRoot()` once in `AppModule`, enable `features.oauthProvider.enabled` and configure `features.oauthProvider.allowedPermissions`. Both `MastraMcpModule.forRoot()` and `forRootAsync()` register the MCP resource automatically. Auth resolves the public URL from `APP_URL`, the Nest global prefix and the controller’s `path`. The resource inherits the provider’s permissions and token lifetimes. With the `api` prefix, both the endpoint and OAuth resource are `${APP_URL}/api/mcp`. Exclude `/.well-known/{*path}` from the prefix for discovery and JWKS. Generate and apply the migrations. API-key clients can send a Bearer key and `x-workspace` when the appropriate API-key feature is enabled. Browser session cookies alone cannot authorize tool calls.

See the [workspace MCP guide](https://github.com/nest-boot/nest-boot/blob/main/apps/docs/content/docs/mastra.mdx#workspace-mcp) and the [Project Manager server](https://github.com/nest-boot/nest-boot/tree/main/apps/project-manager).
