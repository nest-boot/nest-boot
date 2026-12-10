import { MikroORM } from "@mikro-orm/core";
import { AuthModule } from "@nest-boot/auth";
import { GraphQLSchemaBuilderModule } from "@nest-boot/graphql";
import { ScheduleModule } from "@nest-boot/schedule";
import { type DynamicModule, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import type { CustomFieldModule } from "../src/custom-field.module.js";

@Module({})
class MockInfrastructureModule {}

/**
 * @param modules - Static or dynamic modules under test.
 * @returns A compiled application container.
 */
export function compileCustomFieldModule(
  ...modules: (typeof CustomFieldModule | DynamicModule)[]
) {
  return Test.createTestingModule({
    imports: [GraphQLSchemaBuilderModule, ...modules],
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
