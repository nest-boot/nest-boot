import type { User, WithUser, WithWorkspace, Workspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import type { FileModule } from "./file.module.js";

// EntityCtor<FileReferenceOwner> constructor accepted by FileModule.forFeature.
type Owner = Parameters<typeof FileModule.forFeature>[0][number];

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

expectTypeOf(WorkspaceScopedResource).toExtend<Owner>();
expectTypeOf(UserScopedResource).toExtend<Owner>();
expectTypeOf<typeof User>().toExtend<Owner>();
expectTypeOf<typeof Workspace>().toExtend<Owner>();
expectTypeOf(BaseEntity).not.toExtend<Owner>();
expectTypeOf(PlainScopedResource).not.toExtend<Owner>();
expectTypeOf(NullableWorkspaceResource).not.toExtend<Owner>();
expectTypeOf(NullableUserResource).not.toExtend<Owner>();

type PublicServices = Extract<
  keyof typeof import("./index.js"),
  `${string}Service`
>;
expectTypeOf<PublicServices>().toEqualTypeOf<
  "FileService" | "UserFileService" | "WorkspaceFileService"
>();
