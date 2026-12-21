import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { stageIdentity } from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { UserApiKeyEntity } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../../api-key/entities/workspace-api-key.entity.js";
import { User } from "../../core/entities/user.entity.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { assertApiKeyPermissionCeiling } from "./assert-api-key-permission-ceiling.util.js";
import { assertCanGrantPermissions } from "./assert-can-grant-permissions.util.js";
import { assertPermissionCeiling } from "./assert-permission-ceiling.util.js";
import { canGrantPermissions } from "./can-grant-permissions.util.js";

describe("permission delegation", () => {
  it.each(["user", "workspace"] as const)(
    "checks %s roles, direct grants, and credential limits through one snapshot",
    async (scope) => {
      const options = {
        features: {
          workspace: { enabled: true },
          [scope]: {
            ...(scope === "workspace" && { enabled: true }),
            permissions: ["report:read", "report:write", "report:delete"],
            roles: { reader: ["report:read"] },
          },
        },
      };
      expect(
        canGrantPermissions(withAuthTestFeatures(options), scope, [
          "report:read",
        ]),
      ).toBe(false);
      expect(() => {
        assertCanGrantPermissions(withAuthTestFeatures(options), scope, [
          "report:read",
        ]);
      }).toThrow(ForbiddenException);
      await RequestContext.run(
        () => {
          const user = Object.assign(new User(), {
            roles: ["reader"],
            permissions: ["report:write"],
          });
          const workspace = new Workspace();
          const member = Object.assign(new WorkspaceMember(), {
            user,
            workspace,
            roles: ["reader"],
            permissions: ["report:write"],
          });
          stageIdentity({ user, member, workspace });
          expect(
            canGrantPermissions(withAuthTestFeatures(options), scope, [
              "report:read",
              "report:write",
            ]),
          ).toBe(true);
          expect(
            canGrantPermissions(withAuthTestFeatures(options), scope, [
              "report:delete",
            ]),
          ).toBe(false);
          expect(() => {
            assertCanGrantPermissions(withAuthTestFeatures(options), scope, [
              "report:read",
              "report:write",
            ]);
          }).not.toThrow();
          expect(() => {
            assertCanGrantPermissions(withAuthTestFeatures(options), scope, [
              "report:delete",
            ]);
          }).toThrow("permissions exceed issuer permissions");
          stageIdentity({
            apiKey: Object.assign(new UserApiKeyEntity(), {
              user: new User(),
              permissions: ["report:read", "report:delete"],
            }),
          });
          expect(
            canGrantPermissions(withAuthTestFeatures(options), scope, [
              "report:read",
            ]),
          ).toBe(true);
          expect(
            canGrantPermissions(withAuthTestFeatures(options), scope, [
              "report:write",
            ]),
          ).toBe(false);
          expect(
            canGrantPermissions(withAuthTestFeatures(options), scope, [
              "report:delete",
            ]),
          ).toBe(false);
        },
        { type: "test" },
      );
    },
  );

  it("keeps member keys out of user grants and enforces credential ceilings", async () => {
    await RequestContext.run(
      () => {
        expect(() => {
          assertApiKeyPermissionCeiling(
            { features: { workspace: { enabled: true } } },
            ["report:write"],
          );
        }).not.toThrow();
        const workspace = new Workspace();
        const member = Object.assign(new WorkspaceMember(), {
          workspace,
          type: "SERVICE_ACCOUNT",
          roles: [],
          permissions: ["report:read"],
        });
        stageIdentity({
          workspace,
          member,
          apiKey: Object.assign(new WorkspaceApiKeyEntity(), {
            member,
            permissions: ["report:read"],
          }),
        });
        expect(
          canGrantPermissions(
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
            "workspace",
            ["report:read"],
          ),
        ).toBe(true);
        expect(
          canGrantPermissions(
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
            "user",
            ["report:read"],
          ),
        ).toBe(false);
        expect(() => {
          assertApiKeyPermissionCeiling(
            { features: { workspace: { enabled: true } } },
            ["report:read"],
          );
        }).not.toThrow();
        expect(() => {
          assertApiKeyPermissionCeiling(
            { features: { workspace: { enabled: true } } },
            ["report:write"],
          );
        }).toThrow("authenticating API key permissions: report:write");
        stageIdentity({
          apiKey: Object.assign(new WorkspaceApiKeyEntity(), {
            member,
            permissions: [],
          }),
        });
        expect(() => {
          assertApiKeyPermissionCeiling(
            { features: { workspace: { enabled: true } } },
            ["report:read"],
          );
        }).not.toThrow();
        expect(
          canGrantPermissions(
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
            "workspace",
            ["report:read"],
          ),
        ).toBe(true);
      },
      { type: "test" },
    );
  });

  it("compares exact permission values and reports only excessive grants", () => {
    expect(() => {
      assertPermissionCeiling([], [], "Denied");
    }).not.toThrow();
    expect(() => {
      assertPermissionCeiling(["report:read"], ["report:read"], "Denied");
    }).not.toThrow();
    expect(() => {
      assertPermissionCeiling(
        ["report:read", "Report:read"],
        ["report:read"],
        "Denied",
      );
    }).toThrow("Denied: Report:read");
  });
});
