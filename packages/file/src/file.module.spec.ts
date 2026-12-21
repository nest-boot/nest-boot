import { BaseEntity } from "@nest-boot/database";
import { MODULE_METADATA } from "@nestjs/common/constants.js";
import * as fc from "fast-check";

import { FILE_ATTACHMENT_ENTITIES } from "./file.constants.js";
import { FileModule } from "./file.module.js";
import { FileCoreModule } from "./file-core.module.js";
import { FileFeatureModule } from "./file-feature.module.js";
import { UserFileModule } from "./user-file.module.js";
import { mixinUserFile } from "./utils/mixin-user-file.util.js";
import { mixinWorkspaceFile } from "./utils/mixin-workspace-file.util.js";
import { WorkspaceFileModule } from "./workspace-file.module.js";

class Avatar extends mixinUserFile(BaseEntity) {}
class Cover extends mixinWorkspaceFile(BaseEntity) {}
class Image extends mixinWorkspaceFile(BaseEntity) {}

it("provides only the shared core when imported without a feature", () => {
  expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, FileModule)).toEqual([
    FileCoreModule,
  ]);
  expect(Reflect.getMetadata(MODULE_METADATA.EXPORTS, FileModule)).toEqual([
    FileCoreModule,
  ]);
});

it("registers the supplied tables and enables each requested scope once", async () => {
  await fc.assert(
    fc.property(fc.array(fc.constantFrom(Avatar, Cover, Image)), (entities) => {
      const feature = FileModule.forFeature(entities);
      const modules = new Set(
        entities.map((entity) =>
          entity === Avatar ? UserFileModule : WorkspaceFileModule,
        ),
      );
      expect(feature.module).toBe(FileFeatureModule);
      expect(feature.imports).toEqual([...modules]);
      expect(feature.exports).toEqual([...modules]);
      expect(feature.providers).toEqual([
        { provide: FILE_ATTACHMENT_ENTITIES, useValue: entities },
      ]);
    }),
  );
});

it("rejects a business record passed in place of its attachment entity", () => {
  class Post extends BaseEntity {}
  // @ts-expect-error An ordinary business entity has no file relation.
  expect(() => FileModule.forFeature([Post])).toThrow(
    new TypeError("Expected a file attachment entity, received Post"),
  );
});
