import type { AnyMastraTool } from "./any-mastra-tool.type.js";

// Schema extraction must not constrain a subclass's stricter execute context.
export type MastraToolSchemas = Pick<
  AnyMastraTool,
  | "inputSchema"
  | "outputSchema"
  | "suspendSchema"
  | "resumeSchema"
  | "requestContextSchema"
>;
