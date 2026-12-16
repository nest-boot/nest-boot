# @nest-boot/mastra-mcp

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
