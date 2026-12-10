import type { User, WithUser, WithWorkspace, Workspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import type { UserFileModule } from "./user-file.module.js";
import type { WorkspaceFileModule } from "./workspace-file.module.js";

// EntityCtor<UserFileReferenceOwner> accepted by UserFileModule.forFeature.
type UserOwner = Parameters<typeof UserFileModule.forFeature>[0][number];
// EntityCtor<WorkspaceFileReferenceOwner> accepted by WorkspaceFileModule.forFeature.
type WorkspaceOwner = Parameters<
  typeof WorkspaceFileModule.forFeature
>[0][number];

declare class PlainScopedResource {
  id: string;
  workspace: WithWorkspace["workspace"];
}
declare class WorkspaceScopedResource extends BaseEntity {
  workspace: WithWorkspace["workspace"];
}
declare class UserScopedResource extends BaseEntity {
  user: WithUser["user"];
}
declare class NullableWorkspaceResource extends BaseEntity {
  workspace: WithWorkspace<true>["workspace"];
}
declare class NullableUserResource extends BaseEntity {
  user: WithUser<true>["user"];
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

type PublicServices = Extract<
  keyof typeof import("./index.js"),
  `${string}Service`
>;
expectTypeOf<PublicServices>().toEqualTypeOf<
  "FileService" | "UserFileService" | "WorkspaceFileService"
>();
