import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { User } from "../../core/entities/user.entity.js";
import { AuthAbility } from "../auth.ability.js";
import { authorize } from "./authorize.util.js";
import { can } from "./can.util.js";
import { getAuthAbility } from "./get-auth-ability.util.js";
import { runWithAbility } from "./run-with-ability.util.js";

describe("runWithAbility", () => {
  it("starts a RequestContext bound to the explicit ability when none is active", async () => {
    const ability = new AuthAbility([{ action: "read", subject: "Order" }]);

    const result = await runWithAbility(ability, () => {
      expect(RequestContext.isActive()).toBe(true);
      expect(RequestContext.current().type).toBe("ability");
      expect(RequestContext.get(AuthAbility)).toBe(ability);
      expect(getAuthAbility()).toBe(ability);
      expect(can("read", "Order")).toBe(true);
      expect(can("delete", "Order")).toBe(false);
      expect(() => {
        authorize("read", "Order");
      }).not.toThrow();
      expect(() => {
        authorize("delete", "Order");
      }).toThrow(ForbiddenException);
      return "sync-ok";
    });

    expect(result).toBe("sync-ok");
    expect(RequestContext.isActive()).toBe(false);
    expect(() => getAuthAbility()).toThrow(ForbiddenException);
  });

  it("inherits the active RequestContext as a child scope and restores the outer ability afterwards", async () => {
    const outerAbility = new AuthAbility([
      { action: "read", subject: "Order" },
    ]);
    const innerAbility = new AuthAbility([
      { action: "manage", subject: "Invoice" },
    ]);

    await RequestContext.run(
      async () => {
        RequestContext.set("traceId", "trace-123");
        RequestContext.set(User, new User());
        RequestContext.set(AuthAbility, outerAbility);

        expect(getAuthAbility()).toBe(outerAbility);

        const value = await runWithAbility(innerAbility, async () => {
          await Promise.resolve();
          expect(RequestContext.current().type).toBe("http");
          expect(RequestContext.get("traceId")).toBe("trace-123");
          expect(RequestContext.get(AuthAbility)).toBe(innerAbility);
          expect(getAuthAbility()).toBe(innerAbility);
          expect(can("manage", "Invoice")).toBe(true);
          expect(can("read", "Order")).toBe(false);
          return 42;
        });

        expect(value).toBe(42);
        expect(RequestContext.get(AuthAbility)).toBe(outerAbility);
        expect(getAuthAbility()).toBe(outerAbility);
      },
      { type: "http" },
    );
  });

  it("supports nested runWithAbility calls and restores the outer ability when a callback throws", async () => {
    const outer = new AuthAbility([{ action: "read", subject: "Order" }]);
    const inner = new AuthAbility([{ action: "update", subject: "Order" }]);

    await runWithAbility(outer, async () => {
      expect(getAuthAbility()).toBe(outer);

      await expect(
        runWithAbility(inner, () => {
          expect(getAuthAbility()).toBe(inner);
          throw new Error("boom");
        }),
      ).rejects.toThrow("boom");

      expect(getAuthAbility()).toBe(outer);
    });

    expect(() => getAuthAbility()).toThrow(ForbiddenException);
  });
});
