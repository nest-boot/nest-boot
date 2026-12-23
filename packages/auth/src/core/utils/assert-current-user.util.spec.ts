import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { stageIdentity } from "../../../test/fixtures/auth-context.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import { assertCurrentSession } from "./assert-current-session.util.js";
import { assertCurrentUser } from "./assert-current-user.util.js";
import { assertCurrentWorkspace } from "./assert-current-workspace.util.js";
import { assertCurrentWorkspaceMember } from "./assert-current-workspace-member.util.js";
import { assertUserSession } from "./assert-user-session.util.js";

describe("identity assertions", () => {
  describe("request identity checks", () => {
    it.each([
      [User, assertCurrentUser],
      [Session, assertCurrentSession],
      [Workspace, assertCurrentWorkspace],
      [WorkspaceMember, assertCurrentWorkspaceMember],
    ] as const)(
      "checks current %s identity inside and outside a request",
      async (Entity, check) => {
        const target = Object.assign(new Entity(), { id: "one", token: "one" });
        const invoke = (entity: unknown) => {
          check(entity as never);
        };
        expect(() => {
          invoke(target);
        }).toThrow(ForbiddenException);
        await RequestContext.run(
          (context) => {
            expect(() => {
              invoke(target);
            }).toThrow(ForbiddenException);
            context.set<InstanceType<typeof Entity>>(
              Entity === Workspace ? SELECTED_WORKSPACE : Entity,
              target,
            );
            expect(() => {
              invoke(target);
            }).not.toThrow();
            expect(() => {
              invoke(Object.assign(new Entity(), { id: "two", token: "two" }));
            }).toThrow(ForbiddenException);
          },
          { type: "test" },
        );
      },
    );
    it("rejects an unloaded token even when both session objects lack it", async () => {
      await RequestContext.run(
        () => {
          RequestContext.set(Session, new Session());
          expect(() => {
            assertCurrentSession(new Session());
          }).toThrow(ForbiddenException);
        },
        { type: "test" },
      );
    });
    it("rejects a missing member before touching its identity", () => {
      expect(() => {
        assertCurrentWorkspaceMember(null);
      }).toThrow(ForbiddenException);
      expect(() => {
        assertCurrentWorkspaceMember(undefined);
      }).toThrow(ForbiddenException);
    });
    it.each([UserApiKey, WorkspaceApiKey])(
      "keeps self-service unavailable to %s",
      async (Key) => {
        await RequestContext.run(
          () => {
            const user = persistedEntity(new User());
            stageIdentity({ user });
            expect(() => {
              assertUserSession(user);
            }).not.toThrow();
            expect(() => {
              assertUserSession(persistedEntity(new User()));
            }).toThrow(ForbiddenException);
            stageIdentity({
              apiKey: Object.assign(
                Key === UserApiKey ? new UserApiKey() : new WorkspaceApiKey(),
                {
                  ...(Key === UserApiKey
                    ? { user }
                    : { member: persistedEntity(new WorkspaceMember()) }),
                },
              ),
            });
            expect(() => {
              assertUserSession(user);
            }).toThrow("requires a user session");
          },
          { type: "test" },
        );
      },
    );
  });
});
