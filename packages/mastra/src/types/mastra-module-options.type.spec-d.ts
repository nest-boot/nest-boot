import { MastraServerModule } from "../mastra-server.module.js";

/**
 * Compile-time server configuration restrictions for `MastraServerModuleOptions`.
 */
export function verifyMastraServerModuleOptionsTypes(): void {
  // @ts-expect-error Standalone Hono port belongs to NestJS.
  MastraServerModule.forRoot({ port: 4111 });
  const invalidServerOptions = { port: 4111 };
  // @ts-expect-error Variables must not bypass the server configuration boundary.
  MastraServerModule.forRoot(invalidServerOptions);
  const asyncOptions = {
    useFactory: () => Promise.resolve(invalidServerOptions),
  };
  // @ts-expect-error Async factories must not return standalone server configuration.
  MastraServerModule.forRootAsync(asyncOptions);
  // @ts-expect-error NestJS guards own authentication.
  MastraServerModule.forRoot({ auth: { enabled: true } });
  // @ts-expect-error Custom routes belong to NestJS controllers.
  MastraServerModule.forRoot({ customRouteAuthConfig: new Map() });
}
