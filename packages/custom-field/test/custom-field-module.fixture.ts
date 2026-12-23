import { MikroORM, ReferenceKind } from "@mikro-orm/core";
import {
  AuthModule,
  WorkspaceMemberService,
  WorkspaceRole,
} from "@nest-boot/auth";
import { GraphQLModule } from "@nest-boot/graphql";
import { ScheduleModule } from "@nest-boot/schedule";
import { Module, type ModuleMetadata } from "@nestjs/common";
import { Test, type TestingModuleOptions } from "@nestjs/testing";

import { CustomFieldDefinitionRepository } from "../src/repositories/custom-field-definition.repository.js";

@Module({})
class MockInfrastructureModule {}

@Module({
  imports: [
    GraphQLModule.forFeature({
      enums: [
        {
          type: WorkspaceRole,
          values: { ADMIN: { value: "admin" } },
        },
      ],
    }),
  ],
  providers: [
    {
      provide: WorkspaceMemberService,
      useValue: { isRoleDefined: (role: string) => role === "admin" },
    },
  ],
  exports: [WorkspaceMemberService],
})
class MockAuthModule {}

/**
 * @param imports - Static or dynamic modules under test.
 * @param options - Nest testing container options.
 * @returns A compiled application container.
 */
export function compileCustomFieldModule(
  imports: NonNullable<ModuleMetadata["imports"]>,
  options?: TestingModuleOptions,
) {
  return Test.createTestingModule({ imports }, options)
    .overrideProvider(CustomFieldDefinitionRepository)
    .useValue({ loadByKeys: vi.fn() })
    .overrideProvider(MikroORM)
    .useValue({
      em: {
        fork: vi.fn().mockReturnThis(),
        getMetadata: () => ({
          className: "CustomFieldDefinition",
          properties: {
            id: { kind: ReferenceKind.SCALAR },
            key: { kind: ReferenceKind.SCALAR },
            name: { kind: ReferenceKind.SCALAR },
            position: { kind: ReferenceKind.SCALAR },
            createdAt: { kind: ReferenceKind.SCALAR },
            updatedAt: { kind: ReferenceKind.SCALAR },
          },
        }),
        getConnection: () => ({}),
        getRepository: vi.fn(),
      },
      close: vi.fn(),
    })
    .overrideModule(AuthModule)
    .useModule(MockAuthModule)
    .overrideModule(ScheduleModule)
    .useModule(MockInfrastructureModule)
    .compile();
}
