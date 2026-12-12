import { EntityManager, MikroORM } from "@mikro-orm/core";
import { AuthModule } from "@nest-boot/auth";
import { ScheduleModule } from "@nest-boot/schedule";
import { Module, type ModuleMetadata } from "@nestjs/common";
import { Test, type TestingModuleOptions } from "@nestjs/testing";

import { CustomFieldDefinitionRepository } from "../src/repositories/custom-field-definition.repository.js";
import { testRepositories } from "./fixtures/repositories.fixture.js";

@Module({})
class MockInfrastructureModule {}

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
    .useFactory({
      inject: [EntityManager],
      factory: (em: EntityManager) =>
        testRepositories(em).customFieldDefinition,
    })
    .overrideProvider(MikroORM)
    .useValue({
      em: {
        fork: vi.fn().mockReturnThis(),
        getConnection: () => ({}),
        getRepository: vi.fn(),
        getContext: vi.fn().mockReturnThis(),
      },
      close: vi.fn(),
    })
    .overrideModule(AuthModule)
    .useModule(MockInfrastructureModule)
    .overrideModule(ScheduleModule)
    .useModule(MockInfrastructureModule)
    .compile();
}
