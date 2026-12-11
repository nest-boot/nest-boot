import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { Module } from "@nestjs/common";

export const { ConfigurableModuleClass } = new ConfigurableModuleBuilder<
  Record<string, never>
>()
  .setClassMethodName("forRoot")
  .setExtras({}, ({ module }, _, { imports = [], providers }) => {
    // Reuse the static module so root configuration never registers a second set of resolvers.
    @Module({})
    class CustomFieldOptionsModule {}

    return {
      module: CustomFieldOptionsModule,
      imports: [module, ...imports],
      providers,
      exports: [module],
    };
  })
  .build({});
