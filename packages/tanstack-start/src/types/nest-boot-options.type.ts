import type { tanstackStart } from "@tanstack/react-start/plugin/vite";

/** TanStack Start options with a separate Nest HTTP entry and Nest-owned routing. */
export type NestBootOptions = NonNullable<
  Parameters<typeof tanstackStart>[0]
> & {
  /** Nest entry exporting createApp and an optional production listen function, relative to the Vite root. Defaults to src/main.ts. */
  entry?: string;
  /** Production static root relative to the working directory. Defaults to Vite's client output. Use false for external hosting. */
  clientDirectory?: string | false;
  /** Nest handles web requests after backend routes. */
  vite?: { installDevServerMiddleware?: false };
};
