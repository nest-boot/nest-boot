import {
  EntitySchema,
  type Opt,
  type PolicyCallback,
  type Ref,
} from "@mikro-orm/core";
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
    expectTypeOf<InstanceType<typeof Mixed>["user"]>().toEqualTypeOf<
      Ref<User>
    >();
  });

  it("supports nullable user relations and ON DELETE SET NULL when nullable is true", () => {
    const DefaultMixed = mixinUser(BaseEntity);
    expect(
      EntitySchema.REGISTRY.get(DefaultMixed)?.meta.properties.user.nullable,
    ).toBeUndefined();
    expectTypeOf<InstanceType<typeof DefaultMixed>["user"]>().toEqualTypeOf<
      Opt<Ref<User>>
    >();

    const NullableMixed = mixinUser(BaseEntity, {
      property: { nullable: true, deleteRule: "set null" },
    });
    expect(
      EntitySchema.REGISTRY.get(NullableMixed)?.meta.properties.user,
    ).toMatchObject({
      nullable: true,
      deleteRule: "set null",
    });
    expectTypeOf<
      InstanceType<typeof NullableMixed>["user"]
    >().toEqualTypeOf<Ref<User> | null>();

    expect(() =>
      mixinUser(BaseEntity, {
        property: {
          // @ts-expect-error -- "set null" requires nullable: true
          deleteRule: "set null",
        },
      }),
    ).toThrow(/nullable/i);
  });
});
