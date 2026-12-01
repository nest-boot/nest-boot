import { can } from "@nest-boot/auth";

export type CanAuthorizedSubject = Parameters<typeof can>[1];
