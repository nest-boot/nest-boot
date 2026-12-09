import { resolveMastraId } from "./resolve-mastra-id.util.js";

describe("resolveMastraId", () => {
  it("derives snake_case for tools and kebab-case for agents, steps, and workflows without role suffixes", () => {
    expect(resolveMastraId("tool", undefined, "CreateIssueTool")).toBe(
      "create_issue",
    );
    expect(resolveMastraId("agent", undefined, "WorkspaceAgent")).toBe(
      "workspace",
    );
    expect(resolveMastraId("step", undefined, "SummarizeArticleStep")).toBe(
      "summarize-article",
    );
    expect(
      resolveMastraId("workflow", undefined, "ArticlePublishWorkflow"),
    ).toBe("article-publish");
  });

  it("keeps the full formatted name when the suffix does not match or equals the entire class name", () => {
    expect(resolveMastraId("tool", undefined, "Tool")).toBe("tool");
    expect(resolveMastraId("agent", undefined, "Agent")).toBe("agent");
    expect(resolveMastraId("step", undefined, "Step")).toBe("step");
    expect(resolveMastraId("workflow", undefined, "Workflow")).toBe("workflow");
    expect(resolveMastraId("tool", undefined, "MyToolHelper")).toBe(
      "my_tool_helper",
    );
  });

  it("preserves explicit identifiers", () => {
    expect(resolveMastraId("tool", "create_issue", "IgnoredTool")).toBe(
      "create_issue",
    );
    expect(resolveMastraId("agent", "seo-reviewer", "IgnoredAgent")).toBe(
      "seo-reviewer",
    );
    expect(resolveMastraId("step", "step-2", "IgnoredStep")).toBe("step-2");
    expect(resolveMastraId("workflow", "v2-release", "IgnoredWorkflow")).toBe(
      "v2-release",
    );
  });
});
