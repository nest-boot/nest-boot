import { RequestContext } from "@nest-boot/request-context";

import { stageIdentity } from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../api-key/entities/system-account.entity.js";
import { SystemApiKey } from "../../api-key/entities/system-api-key.entity.js";
import { User } from "../../core/entities/user.entity.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { resolveAuthWorkspace } from "./resolve-auth-workspace.util.js";

describe("authenticated workspace scope", () => {
  it("returns no workspace outside an active request", () => {
    expect(
      resolveAuthWorkspace({ features: { workspace: { enabled: true } } }),
    ).toBeNull();
  });
  it.each([
    "active",
    "disabled",
    "wrong-user",
    "wrong-workspace",
    "anonymous",
    "unselected",
  ])("requires verified membership rather than selection alone (%s)", (state) =>
    RequestContext.run(
      () => {
        const user = persistedEntity(new User());
        const workspace = persistedEntity(new Workspace());
        const member = Object.assign(persistedEntity(new WorkspaceMember()), {
          user: state === "wrong-user" ? persistedEntity(new User()) : user,
          workspace:
            state === "wrong-workspace"
              ? persistedEntity(new Workspace())
              : workspace,
          status: state === "disabled" ? "DISABLED" : "ACTIVE",
        });
        stageIdentity({
          user: state === "anonymous" ? null : user,
          workspace: state === "unselected" ? null : workspace,
          member,
        });
        expect(
          resolveAuthWorkspace({ features: { workspace: { enabled: true } } }),
        ).toBe(state === "active" ? workspace : null);
      },
      { type: "test" },
    ),
  );

  it.each([
    "workspace-grant",
    "user-only",
    "empty-key",
    "empty-account",
    "configuration-ceiling",
    "disabled-feature",
  ])("applies effective system grant ceilings (%s)", (state) =>
    RequestContext.run(
      () => {
        const workspace = persistedEntity(new Workspace());
        const grants =
          state === "user-only"
            ? ["admin.user:read"]
            : ["admin.workspace:read"];
        const account = Object.assign(persistedEntity(new SystemAccount()), {
          permissions: state === "empty-account" ? [] : grants,
        });
        const key = Object.assign(persistedEntity(new SystemApiKey()), {
          systemAccount: {
            id: account.id,
            unwrap: () => account,
          } as ApiKey["systemAccount"],
          permissions: state === "empty-key" ? [] : grants,
        });
        const options = withAuthTestFeatures({
          features: {
            workspace: { enabled: state !== "disabled-feature" },
            apiKey: {
              system: {
                enabled: true,
                allowedPermissions:
                  state === "configuration-ceiling"
                    ? ["admin.user:read"]
                    : undefined,
              },
            },
          },
        });
        stageIdentity({ apiKey: key, user: null, member: null, workspace });
        expect(resolveAuthWorkspace(options)).toBe(
          state === "workspace-grant" ? workspace : null,
        );
      },
      { type: "test" },
    ),
  );
});
