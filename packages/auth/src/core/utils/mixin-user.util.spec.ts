import { EntitySchema, type PolicyCallback } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";

import { User } from "../entities/user.entity.js";
import { mixinUser } from "./mixin-user.util.js";

describe("mixinUser", () => {
  it("caches the default mixin per base class with user relation, composite unique, and app.auth.user.id policy", () => {
    const first = mixinUser(BaseEntity);
    const second = mixinUser(BaseEntity);

    expect(first).toBe(second);
    expect(Object.getPrototypeOf(first)).toBe(BaseEntity);

    const schema = EntitySchema.REGISTRY.get(first);
    expect(schema?.meta.abstract).toBe(true);
    expect(schema?.meta.properties.user).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "cascade",
      defaultRaw:
        "(NULLIF(current_setting('app.auth.user.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.properties.user.entity?.()).toBe(User);
    expect(schema?.meta.uniques).toEqual([{ properties: ["user", "id"] }]);

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ user: "user_id" } as never, {} as never)).toBe(
      `"user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid`,
    );
  });

  it("supports custom decorators, property overrides, and automatic restrictive composition", () => {
    const decorator = vi.fn();
    const First = mixinUser(BaseEntity);
    const Mixed = mixinUser(First, {
      property: {
        deleteRule: "restrict",
        createForeignKeyConstraint: false,
      },
      decorators: [decorator],
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.properties.user).toMatchObject({
      deleteRule: "restrict",
      createForeignKeyConstraint: false,
    });
    expect(decorator).toHaveBeenCalledTimes(1);
    expect(decorator).toHaveBeenCalledWith(Mixed.prototype, "user");

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      command: "all",
      type: "restrictive",
      roles: ["authenticated"],
    });
  });

  it("allows disabling the RLS policy", () => {
    const Mixed = mixinUser(BaseEntity, { policy: false });
    expect(EntitySchema.REGISTRY.get(Mixed)?.meta.policies).toEqual([]);
  });
});
