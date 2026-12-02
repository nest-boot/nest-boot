import {
  EntitySchema,
  type Opt,
  type PolicyCallback,
  type Ref,
} from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";

import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { mixinWorkspaceMember } from "./mixin-workspace-member.util.js";

describe("mixinWorkspaceMember", () => {
  it("caches the default mixin per base class with workspaceMember relation, composite unique, and app.auth.workspace_member.id policy", () => {
    const first = mixinWorkspaceMember(BaseEntity);
    const second = mixinWorkspaceMember(BaseEntity);

    expect(first).toBe(second);
    expect(Object.getPrototypeOf(first)).toBe(BaseEntity);

    const schema = EntitySchema.REGISTRY.get(first);
    expect(schema?.meta.abstract).toBe(true);
    expect(schema?.meta.properties.workspaceMember).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "cascade",
      defaultRaw:
        "(NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.properties.workspaceMember.entity?.()).toBe(
      WorkspaceMember,
    );
    expect(schema?.meta.uniques).toEqual([
      { properties: ["workspaceMember", "id"] },
    ]);

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(
      using({ workspaceMember: "workspace_member_id" } as never, {} as never),
    ).toBe(
      `"workspace_member_id" = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid`,
    );
  });

  it("supports custom decorators, property overrides, and automatic restrictive composition", () => {
    const decorator = vi.fn();
    const First = mixinWorkspaceMember(BaseEntity);
    const Mixed = mixinWorkspaceMember(First, {
      property: {
        deleteRule: "restrict",
        createForeignKeyConstraint: false,
      },
      decorators: [decorator],
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.properties.workspaceMember).toMatchObject({
      deleteRule: "restrict",
      createForeignKeyConstraint: false,
    });
    expect(decorator).toHaveBeenCalledTimes(1);
    expect(decorator).toHaveBeenCalledWith(Mixed.prototype, "workspaceMember");

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "restrictive",
      command: "all",
      roles: ["authenticated"],
    });
  });

  it("allows disabling the RLS policy", () => {
    const Mixed = mixinWorkspaceMember(BaseEntity, { policy: false });
    expect(EntitySchema.REGISTRY.get(Mixed)?.meta.policies).toEqual([]);
    expectTypeOf<InstanceType<typeof Mixed>["workspaceMember"]>().toEqualTypeOf<
      Ref<WorkspaceMember>
    >();
  });

  it("supports nullable workspaceMember relations and ON DELETE SET NULL when nullable is true", () => {
    const DefaultMixed = mixinWorkspaceMember(BaseEntity);
    expect(
      EntitySchema.REGISTRY.get(DefaultMixed)?.meta.properties.workspaceMember
        .nullable,
    ).toBeUndefined();
    expectTypeOf<
      InstanceType<typeof DefaultMixed>["workspaceMember"]
    >().toEqualTypeOf<Opt<Ref<WorkspaceMember>>>();

    const NullableMixed = mixinWorkspaceMember(BaseEntity, {
      property: { nullable: true, deleteRule: "set null" },
    });
    expect(
      EntitySchema.REGISTRY.get(NullableMixed)?.meta.properties.workspaceMember,
    ).toMatchObject({
      nullable: true,
      deleteRule: "set null",
    });
    expectTypeOf<
      InstanceType<typeof NullableMixed>["workspaceMember"]
    >().toEqualTypeOf<Ref<WorkspaceMember> | null>();

    expect(() =>
      mixinWorkspaceMember(BaseEntity, {
        property: {
          // @ts-expect-error -- "set null" requires nullable: true
          deleteRule: "set null",
        },
      }),
    ).toThrow(/nullable/i);
  });
});
