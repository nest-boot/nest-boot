import type { ModuleRef } from "@nestjs/core";

/** Common options shared when creating or running a RequestContext. */
export interface RequestContextOptions {
  /**
   * Unique identifier for the request context.
   * Inherits from the parent when available, otherwise generated as a random UUID.
   */
  id?: string;

  /** Nest module reference for application middleware and singleton provider lookup. */
  moduleRef?: ModuleRef;
}
