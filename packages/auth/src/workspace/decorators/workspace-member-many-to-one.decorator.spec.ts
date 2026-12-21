import { MetadataStorage, type Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import { WorkspaceMemberManyToOne } from "./workspace-member-many-to-one.decorator.js";

describe("WorkspaceMemberManyToOne", () => {
  @Entity()
  class ThreadEntity extends BaseEntity {}

  it("configures a composite ManyToOne relation sharing workspace_member_id", () => {
    @Entity()
    class MessageEntity extends BaseEntity {
      @WorkspaceMemberManyToOne(() => ThreadEntity, {
        deleteRule: "cascade",
      })
      thread!: Ref<ThreadEntity>;
    }

    const meta = (MessageEntity as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.thread).toMatchObject({
      ref: true,
      fieldName: "thread_id",
      createForeignKeyConstraint: false,
    });
    expect(meta.properties.__threadTenantConstraint__).toMatchObject({
      mapToPk: true,
      hidden: true,
      deleteRule: "cascade",
      updateRule: "no action",
      joinColumns: ["thread_id", "workspace_member_id"],
      referencedColumnNames: ["id", "workspace_member_id"],
    });
  });
});
