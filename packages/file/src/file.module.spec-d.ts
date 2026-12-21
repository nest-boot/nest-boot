import type { HasUser, HasWorkspace, User, Workspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import type { File, UserFile, WorkspaceFile } from "./index.js";
import type { UserFileModule } from "./user-file.module.js";
import { mixinUserFileReferences } from "./utils/mixin-user-file-references.util.js";
import { mixinWorkspaceFileReferences } from "./utils/mixin-workspace-file-references.util.js";
import type { WorkspaceFileModule } from "./workspace-file.module.js";

expectTypeOf<File>().not.toHaveProperty("kind");
expectTypeOf<UserFile>().not.toHaveProperty("kind");
expectTypeOf<WorkspaceFile>().not.toHaveProperty("kind");

// EntityCtor<UserFileReferenceOwner> accepted by UserFileModule.forFeature.
type UserOwner = Parameters<typeof UserFileModule.forFeature>[0][number];
// EntityCtor<WorkspaceFileReferenceOwner> accepted by WorkspaceFileModule.forFeature.
type WorkspaceOwner = Parameters<
  typeof WorkspaceFileModule.forFeature
>[0][number];

declare class PlainScopedResource {
  id: string;
  workspace: HasWorkspace["workspace"];
}
declare class WorkspaceScopedResource extends BaseEntity {
  constructor(name: string);
  static load(name: string): WorkspaceScopedResource;
  workspace: HasWorkspace["workspace"];
}
declare class UserScopedResource extends BaseEntity {
  constructor(name: string);
  static load(name: string): UserScopedResource;
  user: HasUser["user"];
}
declare class NullableWorkspaceResource extends BaseEntity {
  workspace: HasWorkspace<true>["workspace"];
}
declare class NullableUserResource extends BaseEntity {
  user: HasUser<true>["user"];
}

expectTypeOf(UserScopedResource).toExtend<UserOwner>();
expectTypeOf<typeof User>().toExtend<UserOwner>();
expectTypeOf(WorkspaceScopedResource).not.toExtend<UserOwner>();
expectTypeOf<typeof Workspace>().not.toExtend<UserOwner>();
expectTypeOf(BaseEntity).not.toExtend<UserOwner>();
expectTypeOf(NullableUserResource).not.toExtend<UserOwner>();

expectTypeOf(WorkspaceScopedResource).toExtend<WorkspaceOwner>();
expectTypeOf<typeof Workspace>().toExtend<WorkspaceOwner>();
expectTypeOf(UserScopedResource).not.toExtend<WorkspaceOwner>();
expectTypeOf<typeof User>().not.toExtend<WorkspaceOwner>();
expectTypeOf(BaseEntity).not.toExtend<WorkspaceOwner>();
expectTypeOf(PlainScopedResource).not.toExtend<WorkspaceOwner>();
expectTypeOf(NullableWorkspaceResource).not.toExtend<WorkspaceOwner>();

expectTypeOf(mixinUserFileReferences(UserScopedResource)).toEqualTypeOf<
  typeof UserScopedResource
>();
expectTypeOf(
  mixinWorkspaceFileReferences(WorkspaceScopedResource),
).toEqualTypeOf<typeof WorkspaceScopedResource>();

type PublicServices = Extract<
  keyof typeof import("./index.js"),
  `${string}Service`
>;
expectTypeOf<PublicServices>().toEqualTypeOf<
  "FileService" | "UserFileService" | "WorkspaceFileService"
>();
