import type {
  ToolExecuteContext,
  ToolExecutionContext,
} from "@mastra/core/tools";

import type { MastraToolSchemas } from "./mastra-tool-schemas.type.js";
import type { ToolRequestContext } from "./tool-request-context.type.js";
import type { ToolResume } from "./tool-resume.type.js";
import type { ToolSuspend } from "./tool-suspend.type.js";

/** Typed `execute` context parameter derived from a `BaseTool` subclass or Mastra `Tool`. */
export type ToolContext<T extends MastraToolSchemas> = ToolExecuteContext<
  ToolExecutionContext<ToolSuspend<T>, ToolResume<T>, ToolRequestContext<T>>,
  ToolRequestContext<T>
>;
