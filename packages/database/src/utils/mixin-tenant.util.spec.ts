import {
  EntitySchema,
  type Opt,
  type PolicyCallback,
  type Ref,
} from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";

import { BaseEntity } from "../entities/base.entity.js";
import type { MixinTenantOptions } from "../interfaces/mixin-tenant-options.interface.js";
import { getResourceOwnerType } from "./get-resource-owner-type.util.js";
import { mixinTenant } from "./mixin-tenant.util.js";

describe("mixinTenant", () => {
  @Entity()
  class Organization extends BaseEntity {}

  it("resolves custom owner types through inheritance, including nullable ownership without RLS", () => {
    class Team extends BaseEntity {}
    const TeamOwned = mixinTenant(BaseEntity, {
      property: { entity: () => Team, name: "owner", nullable: true },
      policy: false,
    });
    class Asset extends TeamOwned {}
    class SameOwner extends mixinTenant(Asset, {
      property: { entity: () => Team, name: "team" },
    }) {}
    class Mixed extends mixinTenant(Asset, {
      property: { entity: () => Organization, name: "organization" },
    }) {}

    expect(getResourceOwnerType(BaseEntity)).toBeUndefined();
    expect(getResourceOwnerType(Asset)).toBe(Team);
    expect(getResourceOwnerType(SameOwner)).toBe(Team);
    expect(() => getResourceOwnerType(Mixed)).toThrow(
      /Ambiguous resource ownership/,
    );
  });

  it("creates a ManyToOne tenant mixin with composite unique (tenant, id), defaultRaw, and app.tenant.id policy", () => {
    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => Organization },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.abstract).toBe(true);
    expect(Object.getPrototypeOf(Mixed)).toBe(BaseEntity);
    expect(schema?.meta.properties.tenant).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "cascade",
      returning: true,
      defaultRaw:
        "(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.properties.tenant.index).toBeUndefined();
    expect(schema?.meta.uniques).toEqual([{ properties: ["tenant", "id"] }]);
    expect(schema?.meta.policies).toHaveLength(1);
    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ tenant: "tenant_id" } as never, {} as never)).toBe(
      `"tenant_id" = nullif(current_setting('app.tenant.id', true), '')::uuid`,
    );
  });

  it("forwards whitelisted ManyToOne options, decorators, and policy variable override", () => {
    const decorator = vi.fn();
    const Mixed = mixinTenant(BaseEntity, {
      property: {
        entity: () => Organization,
        name: "organization",
        deleteRule: "restrict",
        createForeignKeyConstraint: false,
        foreignKeyName: "custom_org_fk",
      },
      decorators: [decorator],
      policy: {
        variable: "app.org.id",
      },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(Object.getPrototypeOf(Mixed)).toBe(BaseEntity);
    expect(schema?.meta.properties.organization).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "restrict",
      createForeignKeyConstraint: false,
      foreignKeyName: "custom_org_fk",
      defaultRaw:
        "(NULLIF(current_setting('app.org.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.uniques).toEqual([
      { properties: ["organization", "id"] },
    ]);
    expect(decorator).toHaveBeenCalledWith(Mixed.prototype, "organization");

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(
      using({ organization: "organization_id" } as never, {} as never),
    ).toBe(
      `"organization_id" = nullif(current_setting('app.org.id', true), '')::uuid`,
    );
  });

  it("defaults composed tenant mixins to restrictive when base already has a permissive policy", () => {
    const First = mixinTenant(BaseEntity, {
      property: { entity: () => Organization, name: "org" },
      policy: { variable: "app.org.id" },
    });
    const Second = mixinTenant(First, {
      property: { entity: () => Organization, name: "team" },
      policy: { variable: "app.team.id" },
    });

    expect(EntitySchema.REGISTRY.get(First)?.meta.policies?.[0]?.type).toBe(
      "permissive",
    );
    expect(EntitySchema.REGISTRY.get(Second)?.meta.policies?.[0]?.type).toBe(
      "restrictive",
    );

    @Entity({
      abstract: true,
      policies: [
        {
          command: "select",
          roles: ["authenticated"],
          using: () => "true",
        },
      ],
    })
    abstract class PartialPolicyBase extends BaseEntity {}

    expect(() =>
      mixinTenant(PartialPolicyBase, {
        property: { entity: () => Organization, name: "team" },
        policy: { variable: "app.team.id" },
      }),
    ).toThrow(/partial-command/i);

    @Entity({
      abstract: true,
      policies: [
        {
          command: "select",
          roles: ["authenticated"],
          using: () => "true",
        },
        {
          command: "all",
          roles: ["authenticated"],
          using: () => "true",
          check: () => "true",
        },
      ],
    })
    abstract class SelectThenAllPolicyBase extends BaseEntity {}

    const Covered = mixinTenant(SelectThenAllPolicyBase, {
      property: { entity: () => Organization, name: "team" },
      policy: { variable: "app.team.id" },
    });
    expect(EntitySchema.REGISTRY.get(Covered)?.meta.policies?.[0]?.type).toBe(
      "restrictive",
    );

    @Entity({
      abstract: true,
      policies: [
        {
          type: "restrictive",
          command: "all",
          roles: ["authenticated"],
          using: () => "true",
        },
        {
          command: "all",
          roles: ["anonymous"],
          using: () => "true",
        },
      ],
    })
    abstract class NonCoveringPolicyBase extends BaseEntity {}

    const Uncovered = mixinTenant(NonCoveringPolicyBase, {
      property: { entity: () => Organization, name: "team" },
      policy: { variable: "app.team.id" },
    });
    expect(EntitySchema.REGISTRY.get(Uncovered)?.meta.policies?.[0]?.type).toBe(
      "permissive",
    );
  });

  it("supports self-referencing tenant entities", () => {
    const holder: { target: typeof BaseEntity } = { target: BaseEntity };
    const SelfBase = mixinTenant(BaseEntity, {
      property: { entity: () => holder.target, name: "parent" },
    });

    @Entity()
    class SelfScopedOrg extends SelfBase {}
    holder.target = SelfScopedOrg;

    const schema = EntitySchema.REGISTRY.get(SelfBase);
    expect(schema?.meta.properties.parent).toMatchObject({
      defaultRaw:
        "(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::uuid",
    });
  });

  it("generates a session-backed BEFORE INSERT fallback trigger", () => {
    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => Organization },
      policy: { variable: "app.org.id" },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.triggers).toHaveLength(1);
    const body = schema?.meta.triggers?.[0]?.body;
    expect(typeof body).toBe("function");
    expect(
      (body as (columns: Record<string, string>) => string)({
        tenant: "tenant_id",
      }),
    ).toBe(
      `if new."tenant_id" is null then new."tenant_id" := nullif(current_setting('app.org.id', true), '')::uuid; end if; return new;`,
    );
  });

  it("allows disabling the RLS policy and omits defaultRaw and triggers", () => {
    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => Organization },
      policy: false,
    });
    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.policies).toEqual([]);
    expect(schema?.meta.triggers).toEqual([]);
    expect(schema?.meta.properties.tenant.defaultRaw).toBeUndefined();
    expectTypeOf<InstanceType<typeof Mixed>["tenant"]>().toEqualTypeOf<
      Ref<Organization>
    >();
  });

  it("supports nullable tenant relations and ON DELETE SET NULL when nullable is true", () => {
    const DefaultMixed = mixinTenant(BaseEntity, {
      property: { entity: () => Organization },
    });
    expect(
      EntitySchema.REGISTRY.get(DefaultMixed)?.meta.properties.tenant.nullable,
    ).toBeUndefined();
    expectTypeOf<InstanceType<typeof DefaultMixed>["tenant"]>().toEqualTypeOf<
      Opt<Ref<Organization>>
    >();

    const typedOptions: MixinTenantOptions<Organization> = {
      property: { entity: () => Organization },
    };
    const MixedFromTypedOptions = mixinTenant(BaseEntity, typedOptions);
    expect(
      EntitySchema.REGISTRY.get(MixedFromTypedOptions)?.meta.properties.tenant
        .nullable,
    ).toBeUndefined();
    expectTypeOf<
      InstanceType<typeof MixedFromTypedOptions>["tenant"]
    >().toEqualTypeOf<Ref<Organization>>();

    const NullableMixed = mixinTenant(BaseEntity, {
      property: {
        entity: () => Organization,
        nullable: true,
        deleteRule: "set null",
      },
    });
    const schema = EntitySchema.REGISTRY.get(NullableMixed);
    expect(schema?.meta.properties.tenant).toMatchObject({
      kind: "m:1",
      ref: true,
      nullable: true,
      deleteRule: "set null",
      returning: true,
      defaultRaw:
        "(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::uuid",
    });
    expectTypeOf<
      InstanceType<typeof NullableMixed>["tenant"]
    >().toEqualTypeOf<Ref<Organization> | null>();

    const NullableWithoutPolicy = mixinTenant(BaseEntity, {
      property: {
        entity: () => Organization,
        nullable: true,
      },
      policy: false,
    });
    expect(
      EntitySchema.REGISTRY.get(NullableWithoutPolicy)?.meta.properties.tenant,
    ).toMatchObject({
      nullable: true,
      deleteRule: "cascade",
    });
    @Entity()
    class ConcreteNullableWithoutPolicy extends NullableWithoutPolicy {}
    expect(new ConcreteNullableWithoutPolicy().tenant).toBeNull();
    expectTypeOf<
      InstanceType<typeof NullableWithoutPolicy>["tenant"]
    >().toEqualTypeOf<Ref<Organization> | null>();

    expect(() =>
      mixinTenant<typeof BaseEntity, Organization, "tenant", undefined, true>(
        BaseEntity,
        {
          // @ts-expect-error -- TNullable = true requires property.nullable: true
          property: {
            entity: () => Organization,
            deleteRule: "set null",
          },
        },
      ),
    ).toThrow(/nullable/i);
  });

  it("validates base class, tenant entity, referential actions, and session variable", () => {
    class PlainClass {}

    expect(() =>
      mixinTenant(PlainClass as never, {
        property: { entity: () => Organization },
      }),
    ).toThrow(/BaseEntity/);
    expect(() =>
      mixinTenant(Organization, {
        property: { entity: () => Organization },
      }),
    ).toThrow(/concrete entity/i);
    expect(() =>
      mixinTenant(undefined as never, {
        property: { entity: () => Organization },
      }),
    ).toThrow(/BaseEntity/);
    expect(() => mixinTenant(BaseEntity, undefined as never)).toThrow(
      /property\.entity/,
    );

    mixinTenant<typeof BaseEntity, Organization, "organization">(BaseEntity, {
      // @ts-expect-error -- non-default TProperty requires property.name
      property: { entity: () => Organization },
    });

    const DefaultMixed = mixinTenant(BaseEntity, {
      property: { entity: () => Organization },
    });
    const defaultUsing = EntitySchema.REGISTRY.get(DefaultMixed)?.meta
      .policies?.[0]?.using as PolicyCallback<Record<string, unknown>>;
    expect(() => defaultUsing({}, {} as never)).toThrow(/mapped column/i);

    const NonBaseTenant = mixinTenant(BaseEntity, {
      property: { entity: () => PlainClass as never },
    });
    expect(
      () => EntitySchema.REGISTRY.get(NonBaseTenant)?.meta.properties.tenant,
    ).toThrow(/BaseEntity/);

    expect(() =>
      mixinTenant(BaseEntity, {
        property: { entity: () => Organization, name: " " },
      }),
    ).toThrow(/property/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: { entity: () => Organization },
        policy: { variable: "invalid_without_dot" },
      }),
    ).toThrow(/session variable/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: {
          entity: () => Organization,
          // @ts-expect-error -- "set null" requires nullable: true
          deleteRule: "set null",
        },
      }),
    ).toThrow(/nullable/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: {
          entity: () => Organization,
          nullable: false,
          // @ts-expect-error -- "set null" requires nullable: true
          deleteRule: "set null",
        },
      }),
    ).toThrow(/nullable/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: {
          entity: () => Organization,
          nullable: true,
          // @ts-expect-error -- updateRule does not support "set null"
          updateRule: "set null",
        },
      }),
    ).toThrow(/updateRule/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: {
          entity: () => Organization,
          nullable: "yes" as never,
        },
      }),
    ).toThrow(/nullable/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: {
          entity: () => Organization,
          deleteRule: "SET DEFAULT" as never,
        },
      }),
    ).toThrow(/deleteRule/i);
  });
});
