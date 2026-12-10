import type { Config as MastraConfig } from "@mastra/core/mastra";

/** Runtime Mastra configuration options accepted by `forRoot` / `forRootAsync`. */
export type MastraModuleOptions = Omit<MastraConfig, "server" | "studio">;
