/** Controller options resolved when the MCP root module is registered. */
export interface MastraMcpModuleExtrasOptions {
  /** Path under the Nest global prefix, defaulting to /mcp. */
  path?: string;
  /** Additional class decorators for the generated workspace controller. */
  decorators?: ClassDecorator[];
}
