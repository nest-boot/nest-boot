import type { WithWorkspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import type { StorageModule } from "./storage.module.js";

type Owner = Parameters<typeof StorageModule.forFeature>[0][number];

declare class PlainScopedResource {
  id: string;
  workspace: WithWorkspace["workspace"];
}
declare class ScopedResource extends BaseEntity {
  workspace: WithWorkspace["workspace"];
}
declare class NullableResource extends BaseEntity {
  workspace: WithWorkspace<true>["workspace"];
}

expectTypeOf(ScopedResource).toExtend<Owner>();
expectTypeOf(BaseEntity).not.toExtend<Owner>();
expectTypeOf(PlainScopedResource).not.toExtend<Owner>();
expectTypeOf(NullableResource).not.toExtend<Owner>();
