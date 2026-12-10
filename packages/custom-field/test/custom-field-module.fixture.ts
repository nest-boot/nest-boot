import { MikroORM } from "@mikro-orm/core";
import { AuthModule } from "@nest-boot/auth";
import { GraphQLSchemaBuilderModule } from "@nest-boot/graphql";
import { ScheduleModule } from "@nest-boot/schedule";
import { Module, type ModuleMetadata } from "@nestjs/common";
import { Test } from "@nestjs/testing";

@Module({})
class MockInfrastructureModule {}

/**
 * @param modules - Static or dynamic modules under test.
 * @returns A compiled application container.
 */
export function compileCustomFieldModule(
  ...modules: NonNullable<ModuleMetadata["imports"]>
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
