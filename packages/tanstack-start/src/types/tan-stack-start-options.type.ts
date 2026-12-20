import type { tanstackStart } from "@tanstack/react-start/plugin/vite";

/** TanStack Start options with Nest-owned routing. */
export type TanStackStartOptions = NonNullable<
  Parameters<typeof tanstackStart>[0]
> & {
  /** Production static root relative to the working directory. Defaults to Vite's client output. Use false for external hosting. */
  clientDirectory?: string | false;
  /** Nest handles web requests after backend routes. */
  vite?: { installDevServerMiddleware?: false };
};
