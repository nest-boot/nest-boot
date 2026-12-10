import type { MastraModuleOptions as MastraCoreModuleOptions } from "@mastra/nestjs";

export type MastraServerModuleOptions = Omit<
  MastraCoreModuleOptions,
  "prefix" | "mastra" | "tools" | "auth" | "customRouteAuthConfig"
> & {
  /** API mount path, defaulting to `/api/mastra`. */
  path?: string;
  /** API controller decorators, defaulting to GuardAuthorize("manage", Mastra). */
  decorators?: ClassDecorator[];
  /** Serve the public Studio UI at `${path}/studio`. Defaults to true. */
  studio?: boolean;
  /** Authentication belongs to NestJS guards and `@nest-boot/auth`. */
  auth?: never;
  /** Custom routes belong to NestJS controllers. */
  customRouteAuthConfig?: never;
  /** HTTP port belongs to the host NestJS application. */
  port?: never;
  /** HTTP host belongs to the host NestJS application. */
  host?: never;
  /** Custom Hono routes belong to NestJS controllers. */
  apiRoutes?: never;
  /** Hono middleware is unsupported; use NestJS middleware, guards, or interceptors. */
  middleware?: never;
  /** CORS belongs to the host NestJS application. */
  cors?: never;
  /** Use `path` instead of `@mastra/core`'s `apiPrefix`. */
  apiPrefix?: never;
};
