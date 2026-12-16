/** The Fetch entry exported by a TanStack Start server build. */
export interface TanStackStartServerEntry {
  /**
   * Handles SSR, server routes and server functions.
   * @param request - Incoming HTTP request.
   * @param options - Server-side context created for this request.
   * @param options.context - Data made available to Start handlers.
   * @returns The response, including a streaming body when applicable.
   */
  fetch(
    request: Request,
    options: { context: object },
  ): Response | Promise<Response>;
}
