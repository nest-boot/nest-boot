import type { Type } from "@nestjs/common";
export type JobPermission = readonly [
  subject: Type,
  action: string,
  mode?: "optional",
];
