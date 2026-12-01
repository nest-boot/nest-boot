import { EntitySchema, type PolicyCallback } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";

import { User } from "../entities/user.entity.js";
import { mixinUser } from "./mixin-user.util.js";

describe("mixinUser", () => {
  it("reuses the default standalone mixin with user relation and app.auth.user.id policy", () => {
    const first = mixinUser();
    const second = mixinUser();

    expect(first).toBe(second);

    const schema = EntitySchema.REGISTRY.get(first);
    expect(schema?.meta.abstract).toBe(true);
    expect(schema?.meta.properties.user).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "cascade",
      index: true,
      defaultRaw:
        "(NULLIF(current_setting('app.auth.user.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.properties.user.entity?.()).toBe(User);

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ user: "user_id" }, {} as never)).toBe(
      `"user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid`,
    );
  });

  it("caches the default mixin per base class", () => {
    const first = mixinUser(BaseEntity);
    const second = mixinUser(BaseEntity);

    expect(first).toBe(second);
    expect(Object.getPrototypeOf(first)).toBe(BaseEntity);
  });

  it("supports custom decorators, property overrides, and policy overrides", () => {
    const decorator = vi.fn();
    const Mixed = mixinUser(BaseEntity, {
      property: {
        deleteRule: "restrict",
        fieldName: "owner_id",
      },
      decorators: [decorator],
      policy: {
        command: "select",
        type: "restrictive",
      },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.properties.user).toMatchObject({
      deleteRule: "restrict",
      fieldName: "owner_id",
    });
    expect(decorator).toHaveBeenCalledTimes(1);
    expect(decorator).toHaveBeenCalledWith(Mixed.prototype, "user");

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      command: "select",
      type: "restrictive",
    });
  });

  it("allows disabling the RLS policy", () => {
    const Mixed = mixinUser({ policy: false });
    expect(EntitySchema.REGISTRY.get(Mixed)?.meta.policies).toEqual([]);
  });
});
