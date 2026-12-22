import type { FilterQuery, Ref } from "@mikro-orm/core";
import { BaseEntity, mixinPosition } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import type {
  File,
  FileModule,
  FileModuleOptions,
  UserFile,
  UserFileConnectionArgs,
  WorkspaceFile,
  WorkspaceFileConnectionArgs,
} from "./index.js";
import { mixinUserFile } from "./utils/mixin-user-file.util.js";
import { mixinWorkspaceFile } from "./utils/mixin-workspace-file.util.js";

expectTypeOf<File["kind"]>().toEqualTypeOf<"user" | "workspace">();
expectTypeOf<UserFile["kind"]>().toEqualTypeOf<"user">();
expectTypeOf<WorkspaceFile["kind"]>().toEqualTypeOf<"workspace">();

type PublicServices = Extract<
  keyof typeof import("./index.js"),
  `${string}Service`
>;
expectTypeOf<PublicServices>().toEqualTypeOf<
  "FileService" | "UserFileService" | "WorkspaceFileService"
>();

expectTypeOf<UserFileConnectionArgs["filter"]>().toEqualTypeOf<
  FilterQuery<UserFile> | null | undefined
>();
expectTypeOf<WorkspaceFileConnectionArgs["filter"]>().toEqualTypeOf<
  FilterQuery<WorkspaceFile> | null | undefined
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

expectTypeOf<"primaryKey">().not.toExtend<keyof FileModuleOptions>();
expectTypeOf<"primaryKey">().not.toExtend<
  keyof NonNullable<Parameters<typeof FileModule.forRoot>[0]>
>();
