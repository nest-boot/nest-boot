import type { Ref } from "@mikro-orm/core";
import { BaseEntity, mixinPosition } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import type {
  FileModule,
  ScopedFileWhere,
  UserFile,
  UserFileConnectionArgs,
  WorkspaceFile,
  WorkspaceFileConnectionArgs,
} from "./index.js";
import { mixinUserFile } from "./utils/mixin-user-file.util.js";
import { mixinWorkspaceFile } from "./utils/mixin-workspace-file.util.js";

type PublicServices = Extract<
  keyof typeof import("./index.js"),
  `${string}Service`
>;
expectTypeOf<PublicServices>().toEqualTypeOf<
  "FileService" | "UserFileService" | "WorkspaceFileService"
>();

expectTypeOf<UserFileConnectionArgs["filter"]>().toEqualTypeOf<
  ScopedFileWhere<UserFile> | null | undefined
>();
expectTypeOf<WorkspaceFileConnectionArgs["filter"]>().toEqualTypeOf<
  ScopedFileWhere<WorkspaceFile> | null | undefined
>();

class Cover extends mixinWorkspaceFile(BaseEntity) {}
class Avatar extends mixinUserFile(BaseEntity) {}
type Link = Parameters<typeof FileModule.forFeature>[0][number];

expectTypeOf(Cover).toExtend<Link>();
expectTypeOf(Avatar).toExtend<Link>();
expectTypeOf(BaseEntity).not.toExtend<Link>();
expectTypeOf<"owner">().not.toExtend<keyof Cover>();
expectTypeOf<Cover["file"]>().toEqualTypeOf<Ref<WorkspaceFile>>();
expectTypeOf<Avatar["file"]>().toEqualTypeOf<Ref<UserFile>>();
expectTypeOf<"position">().not.toExtend<keyof Cover>();

class OrderedImage extends mixinPosition(mixinWorkspaceFile(BaseEntity)) {}
expectTypeOf(OrderedImage).toExtend<Link>();
expectTypeOf<OrderedImage["position"]>().toEqualTypeOf<string>();
