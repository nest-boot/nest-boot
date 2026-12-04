import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { stageIdentity } from "../../../test/fixtures/auth-context.fixture.js";
import { User } from "../../core/entities/user.entity.js";
import { AuthAbility } from "../auth.ability.js";
import { authorize } from "./authorize.util.js";
import { can } from "./can.util.js";
import { getAuthAbility } from "./get-auth-ability.util.js";

describe("request authorization helpers", () => {
  class TestSubject {}

  describe("request ability helpers", () => {
    it.each(["context", "identity", "ability"])(
      "throws when %s is missing",
      async (missing) => {
        const check = () => {
          expect(() => can("read", TestSubject)).toThrow(ForbiddenException);
          expect(() => {
            authorize("read", TestSubject);
          }).toThrow(ForbiddenException);
          expect(() => getAuthAbility().rules).toThrow(ForbiddenException);
        };
        if (missing === "context") {
          check();
          return;
        }
        await RequestContext.run(
          () => {
            if (missing !== "identity") {
              RequestContext.set(User, new User());
            }
            if (missing !== "ability") {
              RequestContext.set(
                AuthAbility,
                new AuthAbility([{ action: "read", subject: TestSubject }]),
              );
            }
            check();
          },
          { type: "test" },
        );
      },
    );
    it("evaluates object and field checks with the prepared ability", async () => {
      await RequestContext.run(
        () => {
          RequestContext.set(User, new User());
          RequestContext.set(
            AuthAbility,
            new AuthAbility([
              { action: "update", subject: TestSubject, fields: ["name"] },
            ]),
          );
          expect(can("update", TestSubject)).toBe(true);
          expect(can("update", new TestSubject(), "name")).toBe(true);
          expect(can("update", new TestSubject(), "secret")).toBe(false);
          expect(can("delete", TestSubject)).toBe(false);
          expect(() => {
            authorize("update", new TestSubject(), "name");
          }).not.toThrow();
          expect(() => {
            authorize("update", new TestSubject(), "secret");
          }).toThrow(ForbiddenException);
        },
        { type: "test" },
      );
    });
  });

  describe("request identity changes", () => {
    it("keeps checks request-local across overlapping requests", async () => {
      let releaseFirst!: () => void;
      const firstReady = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      let releaseSecond!: () => void;
      const secondReady = new Promise<void>((resolve) => {
        releaseSecond = resolve;
      });
      const run = (action: string, wait: Promise<void>, signal: () => void) =>
        RequestContext.run(
          async () => {
            RequestContext.set(User, new User());
            RequestContext.set(
              AuthAbility,
              new AuthAbility([{ action, subject: TestSubject }]),
            );
            signal();
            await wait;
            expect(can(action, TestSubject)).toBe(true);
            expect(can(action === "read" ? "write" : "read", TestSubject)).toBe(
              false,
            );
            expect(() => {
              authorize(action, TestSubject);
            }).not.toThrow();
          },
          { type: "test" },
        );
      await Promise.all([
        run("read", secondReady, releaseFirst),
        run("write", firstReady, releaseSecond),
      ]);
      expect(() => can("read", TestSubject)).toThrow(ForbiddenException);
      expect(() => {
        authorize("read", TestSubject);
      }).toThrow(ForbiddenException);
    });
    it("uses the replacement ability and stops exposing a revoked identity", async () => {
      await RequestContext.run(
        () => {
          RequestContext.set(User, new User());
          const initial = new AuthAbility([
            { action: "read", subject: TestSubject },
          ]);
          RequestContext.set(AuthAbility, initial);
          expect(can("read", TestSubject)).toBe(true);
          expect(getAuthAbility().rules).toBe(initial.rules);
          const replacement = new AuthAbility([
            { action: "write", subject: TestSubject },
          ]);
          RequestContext.set(AuthAbility, replacement);
          expect(can("read", TestSubject)).toBe(false);
          expect(() => {
            authorize("read", TestSubject);
          }).toThrow(ForbiddenException);
          expect(() => {
            authorize("write", TestSubject);
          }).not.toThrow();
          expect(getAuthAbility().rules).toBe(replacement.rules);
          stageIdentity({ user: null, apiKey: null });
          // A stale ability alone must not grant access after sign-out.
          RequestContext.set(AuthAbility, replacement);
          expect(() => can("write", TestSubject)).toThrow(ForbiddenException);
          expect(() => getAuthAbility().rules).toThrow(ForbiddenException);
        },
        { type: "test" },
      );
    });
  });
});
