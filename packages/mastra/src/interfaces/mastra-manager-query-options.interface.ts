import type { Type } from "@nestjs/common";

export interface MastraManagerQueryOptions {
  /**
   * Filter primitives to those declared as providers in one of the specified NestJS module classes.
   */
  modules?: readonly Type[];
}
