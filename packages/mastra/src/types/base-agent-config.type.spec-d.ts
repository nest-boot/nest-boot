import type { Agent as MastraAgent } from "@mastra/core/agent";
import { expectTypeOf } from "vitest";

import { BaseAgent } from "../agents/base.agent.js";
import { BaseTool } from "../tools/base.tool.js";
import type { BaseAgentConfig } from "./base-agent-config.type.js";

/**
 * Compile-time identifier and config contracts for `BaseAgent` and `BaseAgentConfig`.
 * @param dynamicId - Non-literal string used to verify compile-time rejection
 */
export function verifyAgentTypeConstraints(dynamicId: string): void {
  class DerivedIdAgent extends BaseAgent({
    name: "Derived",
  }) {
    constructor() {
      super({
        instructions: "Derived id.",
        model: "openai/gpt-4o-mini",
      });
    }
  }

  class ValidCustomIdAgent extends BaseAgent({
    id: "seo-reviewer",
    name: "SEO Reviewer",
    description: "Valid kebab-case id.",
  }) {
    constructor() {
      super({
        instructions: "Valid kebab-case id.",
        model: "openai/gpt-4o-mini",
      });
    }
  }

  class InvalidCamelCaseAgent extends BaseAgent({
    // @ts-expect-error camelCase agent ids must be rejected by KebabCaseIdentifier
    id: "seoReviewer",
    name: "Invalid",
  }) {
    constructor() {
      super({
        instructions: "Invalid camelCase id.",
        model: "openai/gpt-4o-mini",
      });
    }
  }

  class InvalidSnakeCaseAgent extends BaseAgent({
    // @ts-expect-error snake_case agent ids must be rejected by KebabCaseIdentifier
    id: "seo_reviewer",
    name: "Invalid",
  }) {
    constructor() {
      super({
        instructions: "Invalid snake_case id.",
        model: "openai/gpt-4o-mini",
      });
    }
  }

  class InvalidTrailingHyphenAgent extends BaseAgent({
    // @ts-expect-error trailing hyphen agent ids must be rejected by KebabCaseIdentifier
    id: "seo-",
    name: "Invalid",
  }) {
    constructor() {
      super({
        instructions: "Invalid trailing hyphen id.",
        model: "openai/gpt-4o-mini",
      });
    }
  }

  class InvalidDynamicIdAgent extends BaseAgent({
    // @ts-expect-error non-literal string agent ids must be rejected by KebabCaseIdentifier
    id: dynamicId,
    name: "Invalid",
  }) {
    constructor() {
      super({
        instructions: "Invalid dynamic string id.",
        model: "openai/gpt-4o-mini",
      });
    }
  }

  class SampleTool extends BaseTool({
    description: "Sample tool",
  }) {
    execute() {
      return Promise.resolve({});
    }
  }

  class ToolArrayAgent extends BaseAgent({
    name: "Array Tools",
  }) {
    constructor(sampleTool: SampleTool) {
      super({
        instructions: "Accepts tool arrays.",
        model: "openai/gpt-4o-mini",
        tools: [sampleTool],
      });
    }
  }

  expectTypeOf<() => readonly SampleTool[]>().toExtend<
    BaseAgentConfig["tools"]
  >();
  expectTypeOf<() => Promise<DerivedIdAgent[]>>().toExtend<
    BaseAgentConfig["agents"]
  >();
  expectTypeOf<{ sample: SampleTool }>().not.toExtend<
    BaseAgentConfig["tools"]
  >();
  expectTypeOf<() => { derived: DerivedIdAgent }>().not.toExtend<
    BaseAgentConfig["agents"]
  >();
  expectTypeOf<() => Promise<Record<string, never>>>().not.toExtend<
    BaseAgentConfig["workflows"]
  >();
  expectTypeOf<BaseAgentConfig>().not.toHaveProperty("id");
  expectTypeOf<BaseAgentConfig>().not.toHaveProperty("name");
  expectTypeOf<BaseAgentConfig>().not.toHaveProperty("description");
  expectTypeOf<DerivedIdAgent>().toExtend<MastraAgent>();
  expectTypeOf<ValidCustomIdAgent>().toExtend<MastraAgent>();
  expectTypeOf<InvalidCamelCaseAgent>().toExtend<MastraAgent>();
  expectTypeOf<InvalidSnakeCaseAgent>().toExtend<MastraAgent>();
  expectTypeOf<InvalidTrailingHyphenAgent>().toExtend<MastraAgent>();
  expectTypeOf<InvalidDynamicIdAgent>().toExtend<MastraAgent>();
  expectTypeOf<ToolArrayAgent>().toExtend<MastraAgent>();
}
