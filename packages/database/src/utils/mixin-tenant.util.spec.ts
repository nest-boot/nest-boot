import { EntitySchema, type PolicyCallback } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";

import { BaseEntity } from "../entities/base.entity.js";
import { mixinTenant } from "./mixin-tenant.util.js";

describe("mixinTenant", () => {
  @Entity()
  class Organization extends BaseEntity {}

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
          deleteRule: "SET NULL" as never,
        },
      }),
    ).toThrow(/deleteRule/i);
  });
});
