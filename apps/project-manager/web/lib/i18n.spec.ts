import { describe, expect, it } from "vitest";
import { WorkspaceInvitationStatus } from "@/gql/graphql.js";
import enWorkspace from "../../locales/en/workspace.json";
import zhWorkspace from "../../locales/zh/workspace.json";
import issue from "../../locales/zh/issue.json";

const catalogs = import.meta.glob("../../locales/{en,zh}/*.json", {
  eager: true,
  import: "default",
});

function checkKeys(value: unknown, path: string) {
  if (!value || typeof value !== "object") return;
  // These keys are WorkspaceInvitationStatus values returned by GraphQL.
  if (path === "workspace:invite.error.status") return;

  for (const [key, child] of Object.entries(value)) {
    const name = path.endsWith(":") ? path + key : path + "." + key;
    expect(key, name).toMatch(/^[a-z][a-z0-9_]*$/);
    checkKeys(child, name);
  }
}

describe("Project Manager translations", () => {
  it("keeps application namespaces in kebab-case and keys in snake_case", () => {
    for (const [path, catalog] of Object.entries(catalogs)) {
      const namespace = path
        .split("/")
        .at(-1)!
        .replace(/\.json$/, "");
      if (namespace === "thread-ui") continue;
      expect(namespace).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      checkKeys(catalog, namespace + ":");
    }
  });

  it("translates every unavailable invitation state without language fallback", () => {
    const unavailable = Object.values(WorkspaceInvitationStatus).filter(
      (status) => status !== WorkspaceInvitationStatus.PENDING,
    );
    for (const catalog of [enWorkspace, zhWorkspace]) {
      for (const status of unavailable) {
        expect(catalog.invite.error.status).toHaveProperty(
          status,
          expect.stringMatching(/\S/),
        );
      }
    }
  });

  it("distinguishes backlog from work ready to start in Chinese", () => {
    expect(issue.status.backlog).toBe("待规划");
    expect(issue.status.todo).toBe("待处理");
  });
});
