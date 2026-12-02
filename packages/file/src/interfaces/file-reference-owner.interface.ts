import type { WithWorkspace } from "@nest-boot/auth";
import type { BaseEntity } from "@nest-boot/database";

/** File reference owner with a non-null workspace relation. */
export interface FileReferenceOwner extends BaseEntity, WithWorkspace {}
