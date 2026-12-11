import type { HasUser, User } from "@nest-boot/auth";
import type { BaseEntity } from "@nest-boot/database";

/** Resource that can own persisted user-scoped file references. */
export type UserFileReferenceOwner = (BaseEntity & HasUser) | User;
