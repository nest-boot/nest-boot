import type { tanstackStart } from "@tanstack/react-start/plugin/vite";

/** TanStack Start options with a separate Nest HTTP entry and Nest-owned routing. */
export type NestBootOptions = NonNullable<
  Parameters<typeof tanstackStart>[0]
> & {
  /** Nest entry exporting createApp and listen, relative to the Vite root. Defaults to src/main.ts. */
  entry?: string;
  /** Nest handles web requests after backend routes. */
  vite?: { installDevServerMiddleware?: false };
};
