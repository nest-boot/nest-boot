/** Vite options for the Nest HTTP entry. */
export interface NestBootOptions {
  /** Nest entry exporting createApp and an optional production listen function, relative to the Vite root. Defaults to src/main.ts. */
  entry?: string;
}
