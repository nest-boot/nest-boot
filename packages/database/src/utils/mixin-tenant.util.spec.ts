import { EntitySchema, type PolicyCallback, t } from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";

import { BaseEntity } from "../entities/base.entity.js";
import { mixinTenant } from "./mixin-tenant.util.js";

describe("mixinTenant", () => {
  @Entity()
  class Organization extends BaseEntity {}

  it("creates a ManyToOne tenant mixin with inferred PK type, defaultRaw, and app.tenant.id policy", () => {
    const Mixed = mixinTenant({ property: { entity: () => Organization } });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.abstract).toBe(true);
    expect(schema?.meta.properties.tenant).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "cascade",
      index: true,
      defaultRaw:
        "(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.policies).toHaveLength(1);
    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ tenant: "tenant_id" }, {} as never)).toBe(
      `"tenant_id" = nullif(current_setting('app.tenant.id', true), '')::uuid`,
    );
  });

  it("forwards ManyToOne options, decorators, and policy overrides with a base class", () => {
    const decorator = vi.fn();
    const Mixed = mixinTenant(BaseEntity, {
      property: {
        entity: () => Organization,
        name: "organization",
        fieldName: "org_id",
        deleteRule: "restrict",
        createForeignKeyConstraint: false,
      },
      decorators: [decorator],
      policy: {
        variable: "app.org.id",
        type: "restrictive",
        roles: ["app_user"],
      },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(Object.getPrototypeOf(Mixed)).toBe(BaseEntity);
    expect(schema?.meta.properties.organization).toMatchObject({
      kind: "m:1",
      ref: true,
      fieldName: "org_id",
      deleteRule: "restrict",
      createForeignKeyConstraint: false,
      index: true,
      defaultRaw:
        "(NULLIF(current_setting('app.org.id'::text, true), ''::text))::uuid",
    });
    expect(decorator).toHaveBeenCalledWith(Mixed.prototype, "organization");

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "restrictive",
      command: "all",
      roles: ["app_user"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ organization: "org_id" }, {} as never)).toBe(
      `"org_id" = nullif(current_setting('app.org.id', true), '')::uuid`,
    );
  });

  it("infers integer primary keys from target entities", () => {
    @Entity()
    class NumericTenant {
      @PrimaryKey({ type: t.integer })
      id!: number;
    }

    const Mixed = mixinTenant({ property: { entity: () => NumericTenant } });
    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.properties.tenant).toMatchObject({
      defaultRaw:
        "(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::integer",
    });
  });

  it("allows disabling the RLS policy and omits defaultRaw", () => {
    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => Organization },
      policy: false,
    });
    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.policies).toEqual([]);
    expect(schema?.meta.properties.tenant.defaultRaw).toBeUndefined();
  });

  it("validates session variable and property names", () => {
    expect(() =>
      mixinTenant({ property: { entity: () => Organization, name: " " } }),
    ).toThrow(/property/i);
    expect(() =>
      mixinTenant({
        property: { entity: () => Organization },
        policy: { variable: "invalid_without_dot" },
      }),
    ).toThrow(/session variable/i);
    expect(() =>
      mixinTenant({
        property: { entity: () => Organization },
        policy: { roles: [] },
      }),
    ).toThrow(/roles/i);
  });

  it("rejects composite primary keys even when columnType is explicit", () => {
    @Entity()
    class CompositeTenant {
      @PrimaryKey({ type: t.uuid })
      regionId!: string;

      @PrimaryKey({ type: t.uuid })
      tenantId!: string;
    }

    const Mixed = mixinTenant({
      property: { entity: () => CompositeTenant, columnType: "uuid" },
    });
    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(() => schema?.meta.properties.tenant).toThrow(/composite primary/i);
  });

  it("rejects unsupported relation mapping options at runtime", () => {
    expect(() =>
      mixinTenant({
        property: { entity: () => Organization, nullable: true } as never,
      }),
    ).toThrow(/nullable/i);
    expect(() =>
      mixinTenant({
        property: { entity: () => Organization, mapToPk: true } as never,
      }),
    ).toThrow(/mapToPk/i);
    expect(() =>
      mixinTenant({
        property: { entity: () => Organization, targetKey: "slug" } as never,
      }),
    ).toThrow(/targetKey/i);
    expect(() =>
      mixinTenant({
        property: {
          entity: () => Organization,
          joinColumns: ["a", "b"],
        } as never,
      }),
    ).toThrow(/single-column/i);
  });
});
