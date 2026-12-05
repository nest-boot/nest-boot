import { Agent as MastraAgent } from "@mastra/core/agent";
import { kebabCase } from "lodash-es";

import type { BaseAgentConfig } from "../types/base-agent-config.type.js";
import { wrapAgentDiscovery } from "../utils/wrap-agent-discovery.util.js";

/**
 * Base NestJS-injectable Mastra agent that automatically derives its `id`
 * from the concrete subclass name in kebab-case unless explicitly overridden,
 * and filters discovered tools, sub-agents, and workflows through `@MastraAuthorize(...)` metadata.
 */
export abstract class BaseAgent extends MastraAgent {
  constructor(config: BaseAgentConfig) {
    super({
      ...config,
      id: config.id ?? kebabCase(new.target.name),
    });
    wrapAgentDiscovery(this);
  }
}
