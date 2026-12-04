import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { AuthAbility } from "../auth.ability.js";
import { getAuthAbility } from "./get-auth-ability.util.js";

describe("getAuthAbility().rules", () => {
  it("rejects access outside a request", () => {
    expect(() => getAuthAbility().rules).toThrow(ForbiddenException);
  });

  it("rejects when AuthAbility is missing or cleared in RequestContext", async () => {
    await RequestContext.run(
      () => {
        expect(() => getAuthAbility().rules).toThrow(ForbiddenException);
        RequestContext.delete(AuthAbility);
        expect(() => getAuthAbility().rules).toThrow(ForbiddenException);
      },
      { type: "test" },
    );
  });

  it("reads the prepared ability directly from RequestContext", async () => {
    await RequestContext.run(
      () => {
        const ability = new AuthAbility();
        RequestContext.set(AuthAbility, ability);
        expect(getAuthAbility().rules).toBe(ability.rules);
        RequestContext.delete(AuthAbility);
        expect(() => getAuthAbility().rules).toThrow(ForbiddenException);
      },
      { type: "test" },
    );
  });
});

describe("request authorization helpers", () => {
  class TestSubject {}

  describe("explicit ability access", () => {
    it("returns the concrete instance with unchanged CASL event and update behavior", async () => {
      await RequestContext.run(
        () => {
          const ability = new AuthAbility();
          RequestContext.set(AuthAbility, ability);
          expect(getAuthAbility()).toBe(ability);
          const handler = vi.fn();
          const unsubscribe = getAuthAbility().on("updated", handler);
          const rules = [{ action: "read", subject: TestSubject }];
          expect(getAuthAbility().update(rules)).toBe(ability);
          expect(handler).toHaveBeenCalledWith({
            target: ability,
            ability,
            rules,
          });
          unsubscribe();
          getAuthAbility().update([]);
          expect(handler).toHaveBeenCalledTimes(1);
        },
        { type: "test" },
      );
    });
  });
});
