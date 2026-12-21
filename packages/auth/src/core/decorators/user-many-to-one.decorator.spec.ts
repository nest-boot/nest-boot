import { MetadataStorage, type Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import { UserManyToOne } from "./user-many-to-one.decorator.js";

describe("UserManyToOne", () => {
  @Entity()
  class FolderEntity extends BaseEntity {}

  it("configures a composite ManyToOne relation sharing user_id", () => {
    @Entity()
    class NoteEntity extends BaseEntity {
      @UserManyToOne(() => FolderEntity, {
        nullable: true,
        deleteRule: "cascade",
      })
      folder: Ref<FolderEntity> | null = null;
    }

    const meta = (NoteEntity as unknown as Record<symbol, any>)[
      MetadataStorage.META_SYMBOL
    ];
    expect(meta.properties.folder).toMatchObject({
      ref: true,
      nullable: true,
      fieldName: "folder_id",
      createForeignKeyConstraint: false,
    });
    expect(meta.properties.__folderTenantConstraint__).toMatchObject({
      mapToPk: true,
      hidden: true,
      deleteRule: "cascade",
      updateRule: "no action",
      joinColumns: ["folder_id", "user_id"],
      referencedColumnNames: ["id", "user_id"],
    });
  });
});
