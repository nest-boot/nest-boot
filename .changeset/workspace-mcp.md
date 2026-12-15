---
"@nest-boot/mastra": minor
"@nest-boot/mastra-mcp": minor
---

Install `@nest-boot/mastra-mcp` to expose tools over Streamable HTTP. Pass `MastraMcpModuleOptions` to `MastraMcpModule.forRoot()` or inject selected instances with `forRootAsync()`. The dynamic controller injects a singleton `MastraMcpServerFactory`, which resolves callbacks and checks explicit `@MastraAuthorize` rules on each authorized request. The controller closes each native `MCPServer` after use. Tasks and continuations stay bound to the OAuth client and workspace member across access token refreshes. Install `@nest-boot/request-context` as a peer dependency.

MCP tools receive only the caller’s subject identifier in `authInfo.extra.sub`. Trusted tools can read the current OAuth access token from `authInfo.token`. API key secrets stay private and Mastra omits the token from persisted task context.

**Breaking TypeScript change for `@nest-boot/mastra`** — `BaseAgent` and `MastraMcpModule` accept instance arrays and sync or async callbacks returning arrays for `tools`, `agents` and `workflows`. Replace keyed objects with arrays such as `tools: [listIssuesTool]` or `tools: () => [listIssuesTool]`. Update alias references to the instance IDs. Already compiled v8 agents retain their keyed records at runtime. Use `@MastraAuthorize` for per-request permissions. The MCP module still accepts an asynchronous options factory.
