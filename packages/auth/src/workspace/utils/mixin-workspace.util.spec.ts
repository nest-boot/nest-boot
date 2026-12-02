import {
  EntitySchema,
  type Opt,
  type PolicyCallback,
  type Ref,
} from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";

import { Workspace } from "../entities/workspace.entity.js";
import type { MixinWorkspaceOptions } from "../interfaces/mixin-workspace-options.interface.js";
import { mixinWorkspace } from "./mixin-workspace.util.js";

describe("mixinWorkspace", () => {
  it("caches the default mixin per base class with workspace relation, composite unique, and app.auth.workspace.id policy", () => {
    const first = mixinWorkspace(BaseEntity);
    const second = mixinWorkspace(BaseEntity);

    expect(first).toBe(second);
    expect(Object.getPrototypeOf(first)).toBe(BaseEntity);

    const schema = EntitySchema.REGISTRY.get(first);
    expect(schema?.meta.abstract).toBe(true);
    expect(schema?.meta.properties.workspace).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "cascade",
      defaultRaw:
        "(NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.properties.workspace.entity?.()).toBe(Workspace);
    expect(schema?.meta.uniques).toEqual([{ properties: ["workspace", "id"] }]);

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ workspace: "workspace_id" } as never, {} as never)).toBe(
      `"workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid`,
    );
  });

  it("supports custom decorators, property overrides, and automatic restrictive composition", () => {
    const decorator = vi.fn();
    const First = mixinWorkspace(BaseEntity);
    const Mixed = mixinWorkspace(First, {
      property: {
        deleteRule: "restrict",
        createForeignKeyConstraint: false,
      },
      decorators: [decorator],
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.properties.workspace).toMatchObject({
      deleteRule: "restrict",
      createForeignKeyConstraint: false,
    });
    expect(decorator).toHaveBeenCalledTimes(1);
    expect(decorator).toHaveBeenCalledWith(Mixed.prototype, "workspace");

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "restrictive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ workspace: "workspace_id" } as never, {} as never)).toBe(
      `"workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid`,
    );
  });

  it("allows disabling the RLS policy", () => {
    const Mixed = mixinWorkspace(BaseEntity, { policy: false });
    expect(EntitySchema.REGISTRY.get(Mixed)?.meta.policies).toEqual([]);
    expectTypeOf<InstanceType<typeof Mixed>["workspace"]>().toEqualTypeOf<
      Ref<Workspace>
    >();
  });

  it("supports nullable workspace relations and ON DELETE SET NULL when nullable is true", () => {
    const DefaultMixed = mixinWorkspace(BaseEntity);
    expect(
      EntitySchema.REGISTRY.get(DefaultMixed)?.meta.properties.workspace
        .nullable,
    ).toBeUndefined();
    expectTypeOf<
      InstanceType<typeof DefaultMixed>["workspace"]
    >().toEqualTypeOf<Opt<Ref<Workspace>>>();

    const typedOptions: MixinWorkspaceOptions = {};
    const TypedMixed = mixinWorkspace(BaseEntity, typedOptions);
    expect(
      EntitySchema.REGISTRY.get(TypedMixed)?.meta.properties.workspace.nullable,
    ).toBeUndefined();
    expectTypeOf<InstanceType<typeof TypedMixed>["workspace"]>().toEqualTypeOf<
      Ref<Workspace>
    >();

    const NullableMixed = mixinWorkspace(BaseEntity, {
      property: { nullable: true, deleteRule: "set null" },
    });
    expect(
      EntitySchema.REGISTRY.get(NullableMixed)?.meta.properties.workspace,
    ).toMatchObject({
      nullable: true,
      deleteRule: "set null",
    });
    expectTypeOf<
      InstanceType<typeof NullableMixed>["workspace"]
    >().toEqualTypeOf<Ref<Workspace> | null>();

    expect(() =>
      mixinWorkspace<typeof BaseEntity, undefined, true>(BaseEntity, {
        // @ts-expect-error -- TNullable = true requires property.nullable: true
        property: {
          deleteRule: "set null",
        },
      }),
    ).toThrow(/nullable/i);

    expect(() =>
      mixinWorkspace(BaseEntity, {
        property: {
          // @ts-expect-error -- "set null" requires nullable: true
          deleteRule: "set null",
        },
      }),
    ).toThrow(/nullable/i);
  });
});
