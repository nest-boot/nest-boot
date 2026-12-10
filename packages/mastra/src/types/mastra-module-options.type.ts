import type { Config } from "@mastra/core/mastra";

/** Options for the shared Mastra runtime. */
export type MastraModuleOptions = Omit<Config, "server" | "studio">;
