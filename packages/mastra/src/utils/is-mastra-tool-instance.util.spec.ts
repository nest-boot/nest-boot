import { createTool } from "@mastra/core/tools";

import { BaseTool } from "../tools/base.tool.js";
import { concealToolInstanceDependencies } from "./conceal-tool-instance-dependencies.util.js";
import { isMastraToolInstance } from "./is-mastra-tool-instance.util.js";

describe("Mastra tool detection and serialization", () => {
  it("identifies Mastra tools and conceals non-Mastra DI properties without touching plain functional tools", () => {
    expect(isMastraToolInstance(null)).toBe(false);
    expect(isMastraToolInstance("not-a-tool")).toBe(false);

    const functionalTool = createTool({
      id: "plain-functional",
      description: "Functional tool",
      execute: () => Promise.resolve({ ok: true }),
    });
    expect(isMastraToolInstance(functionalTool)).toBe(true);
    concealToolInstanceDependencies(null);
    concealToolInstanceDependencies(functionalTool);

    class InjectedTool extends BaseTool({
      description: "Tool with injected service",
    }) {
      readonly injectedService = { circular: true };

      execute() {
        return Promise.resolve({});
      }
    }

    const tool = new InjectedTool();
    Object.defineProperty(tool, "nonConfigurableProp", {
      value: 1,
      enumerable: true,
      configurable: false,
    });
    concealToolInstanceDependencies(tool);

    expect(Object.keys({ ...tool })).not.toContain("injectedService");
    expect(Object.keys({ ...tool })).toContain("nonConfigurableProp");
  });
});
