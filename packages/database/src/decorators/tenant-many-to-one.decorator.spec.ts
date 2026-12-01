import { MetadataStorage, type Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";

import { BaseEntity } from "../entities/base.entity.js";
import { TenantManyToOne } from "./tenant-many-to-one.decorator.js";

describe("TenantManyToOne", () => {
  @Entity()
  class ParentEntity extends BaseEntity {}

  it("derives composite joinColumns, ownColumns, referencedColumnNames, and defaults", () => {
    @Entity()
    class ChildEntity extends BaseEntity {
      @TenantManyToOne(() => ParentEntity, {
        nullable: true,
        deleteRule: "cascade",
      })
      workflowState: Ref<ParentEntity> | null = null;
    }

    const meta = (ChildEntity as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.workflowState).toMatchObject({
      ref: true,
      nullable: true,
      deleteRule: "cascade",
      updateRule: "no action",
      joinColumns: ["workflow_state_id", "tenant_id"],
      referencedColumnNames: ["id", "tenant_id"],
      ownColumns: ["workflow_state_id"],
      columnTypes: ["uuid", "uuid"],
    });
  });

  it("allows overriding field names, tenant column, and column types", () => {
    @Entity()
    class CustomChildEntity extends BaseEntity {
      @TenantManyToOne(() => ParentEntity, {
        fieldName: "state_id",
        tenantFieldName: "org_id",
        referencedColumnName: "uuid",
        referencedTenantColumnName: "organization_id",
        columnTypes: ["text", "integer"],
        foreignKeyName: "custom_fk",
      })
      state!: Ref<ParentEntity>;
    }

    const meta = (CustomChildEntity as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.state).toMatchObject({
      ref: true,
      joinColumns: ["state_id", "org_id"],
      referencedColumnNames: ["uuid", "organization_id"],
      ownColumns: ["state_id"],
      columnTypes: ["text", "integer"],
      foreignKeyName: "custom_fk",
    });
  });

  it("defaults nullable relations to deleteRule 'no action' and rejects 'set null'", () => {
    @Entity()
    class NullableChildEntity extends BaseEntity {
      @TenantManyToOne(() => ParentEntity, { nullable: true })
      parent: Ref<ParentEntity> | null = null;
    }

    const meta = (NullableChildEntity as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.parent.deleteRule).toBe("no action");

    expect(() => {
      class BadChildEntity extends BaseEntity {
        @TenantManyToOne(() => ParentEntity, {
          nullable: true,
          deleteRule: "set null",
        })
        parent: Ref<ParentEntity> | null = null;
      }
      return BadChildEntity;
    }).toThrow(/set null/i);

    expect(() => {
      class BadUpdateEntity extends BaseEntity {
        @TenantManyToOne(() => ParentEntity, {
          updateRule: "set default",
        })
        parent!: Ref<ParentEntity>;
      }
      return BadUpdateEntity;
    }).toThrow(/set default/i);
  });
});
