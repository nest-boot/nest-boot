import { DeferMode, MetadataStorage, type Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import * as fc from "fast-check";

import { BaseEntity } from "../entities/base.entity.js";
import { TenantManyToOne } from "./tenant-many-to-one.decorator.js";

describe("TenantManyToOne", () => {
  @Entity()
  class ParentEntity extends BaseEntity {}

  it("derives composite joinColumns, referencedColumnNames, and defaults", () => {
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
      fieldName: "workflow_state_id",
      createForeignKeyConstraint: false,
    });
    expect(meta.properties.__workflowStateTenantConstraint__).toMatchObject({
      mapToPk: true,
      hidden: true,
      nullable: true,
      createForeignKeyConstraint: true,
      deleteRule: "cascade",
      updateRule: "no action",
      joinColumns: ["workflow_state_id", "tenant_id"],
      referencedColumnNames: ["id", "tenant_id"],
    });
  });

  it("allows overriding fieldName, tenantFieldName, and foreignKeyName", () => {
    @Entity()
    class CustomChildEntity extends BaseEntity {
      @TenantManyToOne(() => ParentEntity, {
        fieldName: "state_id",
        tenantFieldName: "org_id",
        foreignKeyName: "custom_fk",
        deferMode: DeferMode.INITIALLY_DEFERRED,
        deleteRule: " RESTRICT " as never,
        updateRule: "cascade",
        hidden: true,
        lazy: true,
        comment: "State",
      })
      state!: Ref<ParentEntity>;
    }

    const meta = (CustomChildEntity as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.state).toMatchObject({
      ref: true,
      fieldName: "state_id",
      hidden: true,
      lazy: true,
      comment: "State",
      createForeignKeyConstraint: false,
    });
    expect(meta.properties.__stateTenantConstraint__).toMatchObject({
      joinColumns: ["state_id", "org_id"],
      referencedColumnNames: ["id", "org_id"],
      foreignKeyName: "custom_fk",
      comment: "State",
      deferMode: DeferMode.INITIALLY_DEFERRED,
      deleteRule: "restrict",
      updateRule: "cascade",
    });
  });

  it("keeps an explicitly requested composite index when constraints are disabled", () => {
    @Entity()
    class IndexedChild extends BaseEntity {
      @TenantManyToOne(() => ParentEntity, {
        createForeignKeyConstraint: false,
      })
      parent!: Ref<ParentEntity>;

      @TenantManyToOne(() => ParentEntity, {
        createForeignKeyConstraint: false,
        index: "custom_index",
      })
      indexed!: Ref<ParentEntity>;
    }

    const meta = (IndexedChild as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.parent.createForeignKeyConstraint).toBe(false);
    expect(meta.properties.__parentTenantConstraint__).toBeUndefined();
    expect(meta.properties.__indexedTenantConstraint__).toMatchObject({
      createForeignKeyConstraint: false,
      joinColumns: ["indexed_id", "tenant_id"],
      deleteRule: "no action",
    });
    expect(meta.indexes).toEqual([
      {
        type: "btree",
        properties: "__indexedTenantConstraint__",
        name: "custom_index",
      },
    ]);
  });

  it("maps the same columns for every combination of FK and index options", async () => {
    await fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.constantFrom("tenant_id", "org_id", "workspace_id"),
        (createForeignKeyConstraint, index, nullable, tenantFieldName) => {
          class Row extends BaseEntity {}
          TenantManyToOne(() => ParentEntity, {
            tenantFieldName,
            createForeignKeyConstraint,
            index,
            nullable,
          })(Row.prototype, "parent");
          const meta = (Row as unknown as Record<symbol, any>)[
            MetadataStorage.META_SYMBOL
          ];
          expect(meta.properties.parent).toMatchObject({
            fieldName: "parent_id",
            ref: true,
            nullable,
            createForeignKeyConstraint: false,
          });
          expect(meta.properties.parent.entity()).toBe(ParentEntity);
          const constraint = meta.properties.__parentTenantConstraint__;
          if (createForeignKeyConstraint || index) {
            expect(constraint.entity()).toBe(ParentEntity);
            expect(constraint).toMatchObject({
              joinColumns: ["parent_id", tenantFieldName],
              referencedColumnNames: ["id", tenantFieldName],
              createForeignKeyConstraint,
              hidden: true,
              mapToPk: true,
            });
          } else {
            expect(constraint).toBeUndefined();
          }
          expect(meta.indexes).toEqual(
            index
              ? [
                  {
                    type: "btree",
                    properties: "__parentTenantConstraint__",
                    name: undefined,
                  },
                ]
              : [],
          );
        },
      ),
    );
  });

  it("rejects non-string properties and invalid relation targets", () => {
    class Owner extends BaseEntity {}
    expect(() => {
      TenantManyToOne(() => ParentEntity)(Owner.prototype, Symbol("owner"));
    }).toThrow("TenantManyToOne can only decorate string properties");
    TenantManyToOne(() => BaseEntity)(Owner.prototype, "valid");
    TenantManyToOne(() => null as never)(Owner.prototype, "invalid");
    const meta = (Owner as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.valid.entity()).toBe(BaseEntity);
    expect(() => meta.properties.invalid.entity()).toThrow(
      "TenantManyToOne requires a target entity extending BaseEntity",
    );
  });

  it("defaults nullable relations to deleteRule 'no action' and rejects unsafe rules and non-BaseEntity targets", () => {
    @Entity()
    class NullableChildEntity extends BaseEntity {
      @TenantManyToOne(() => ParentEntity, { nullable: true })
      parent: Ref<ParentEntity> | null = null;
    }

    const meta = (NullableChildEntity as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.__parentTenantConstraint__.deleteRule).toBe(
      "no action",
    );

    expect(() => {
      class BadChildEntity extends BaseEntity {
        @TenantManyToOne(() => ParentEntity, {
          nullable: true,
          deleteRule: "SET NULL" as never,
        })
        parent: Ref<ParentEntity> | null = null;
      }
      return BadChildEntity;
    }).toThrow(/deleteRule: 'SET NULL'/);

    expect(() => {
      class BadUpdateEntity extends BaseEntity {
        @TenantManyToOne(() => ParentEntity, {
          updateRule: "set default" as never,
        })
        parent!: Ref<ParentEntity>;
      }
      return BadUpdateEntity;
    }).toThrow(/updateRule: 'set default'/i);

    class PlainTarget {}
    class NonBaseTargetOwner extends BaseEntity {
      @TenantManyToOne(() => PlainTarget as never)
      parent!: Ref<ParentEntity>;
    }
    const nonBaseMeta = (NonBaseTargetOwner as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(() => nonBaseMeta.properties.parent.entity()).toThrow(/BaseEntity/);
  });
});
