import { MetadataStorage, type Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import { WorkspaceManyToOne } from "./workspace-many-to-one.decorator.js";

describe("WorkspaceManyToOne", () => {
  @Entity()
  class ProjectEntity extends BaseEntity {}

  it("configures a composite ManyToOne relation sharing workspace_id", () => {
    @Entity()
    class IssueEntity extends BaseEntity {
      @WorkspaceManyToOne(() => ProjectEntity, {
        nullable: true,
        deleteRule: "no action",
      })
      project: Ref<ProjectEntity> | null = null;
    }

    const meta = (IssueEntity as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.project).toMatchObject({
      ref: true,
      nullable: true,
      fieldName: "project_id",
      createForeignKeyConstraint: false,
    });
    expect(meta.properties.__projectTenantConstraint__).toMatchObject({
      mapToPk: true,
      hidden: true,
      deleteRule: "no action",
      updateRule: "no action",
      joinColumns: ["project_id", "workspace_id"],
      referencedColumnNames: ["id", "workspace_id"],
    });
  });
});
