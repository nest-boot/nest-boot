import { EntityManager } from "@mikro-orm/core";
import {
  AuthGuard,
  type AuthModuleOptions,
  UserRepository,
  UserService,
  WorkspaceMemberRepository,
  WorkspaceRepository,
  WorkspaceService,
} from "@nest-boot/auth";
import { type DynamicModule, Module, type Provider } from "@nestjs/common";
import {
  PARAMTYPES_METADATA,
  SELF_DECLARED_DEPS_METADATA,
} from "@nestjs/common/constants.js";

const authOptionsToken = (
  Reflect.getMetadata(SELF_DECLARED_DEPS_METADATA, UserService) as
    | { param: symbol }[]
    | undefined
)?.find(({ param }) => param.description === "AUTH_MODULE_OPTIONS")?.param;

const authContextToken = (
  Reflect.getMetadata(PARAMTYPES_METADATA, WorkspaceService) as
    | unknown[]
    | undefined
)?.[4] as symbol | undefined;

/**
 * Builds DI providers for `AuthGuard`, `UserService`, and `WorkspaceService` without Better Auth persistence.
 * @param options - Auth module options controlling admin roles and workspace enablement.
 * @returns Module-scoped providers for test containers.
 */
function createAuthProviders(
  options: AuthModuleOptions = { features: { workspace: { enabled: true } } },
): Provider[] {
  const workspaceEnabled = options.features?.workspace?.enabled === true;
  return [
    { provide: EntityManager, useValue: {} },
    { provide: UserRepository, useValue: {} },
    { provide: WorkspaceRepository, useValue: {} },
    { provide: WorkspaceMemberRepository, useValue: {} },
    ...(authOptionsToken
      ? [{ provide: authOptionsToken, useValue: options }]
      : []),
    ...(authContextToken ? [{ provide: authContextToken, useValue: {} }] : []),
    AuthGuard,
    UserService,
    ...(workspaceEnabled
      ? [WorkspaceService]
      : [{ provide: WorkspaceService, useValue: null }]),
  ];
}

/** Test module providing real AuthGuard, UserService, and WorkspaceService via Nest DI. */
@Module({
  providers: createAuthProviders(),
  exports: [AuthGuard, UserService, WorkspaceService],
})
export class MockAuthModule {
  /**
   * Configures Auth DI services with explicit role or workspace options.
   * @param options - Auth module options for the test container.
   * @returns Dynamic module exporting AuthGuard, UserService, and WorkspaceService.
   */
  static forRoot(options?: AuthModuleOptions): DynamicModule {
    return {
      module: MockAuthModule,
      providers: createAuthProviders(options),
      exports: [AuthGuard, UserService, WorkspaceService],
    };
  }
}
