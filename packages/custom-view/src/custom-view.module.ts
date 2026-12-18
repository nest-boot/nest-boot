import { GraphQLModule } from "@nest-boot/graphql";
import type { ConnectionClass } from "@nest-boot/graphql-connection";
import { type DynamicModule, Module } from "@nestjs/common";

import { CUSTOM_VIEW_FEATURE_RESOURCES } from "./custom-view.constants.js";
import { ConfigurableModuleClass } from "./custom-view.module-definition.js";
import { CustomViewCoreModule } from "./custom-view-core.module.js";
import {
  customViewResourceTypeEnum,
  userCustomViewResourceTypeEnum,
  workspaceCustomViewResourceTypeEnum,
} from "./enums/custom-view-resource-type.enum.js";
import { UserCustomViewModule } from "./user-custom-view.module.js";
import { describeViewResource } from "./utils/describe-view-resource.util.js";
import { WorkspaceCustomViewModule } from "./workspace-custom-view.module.js";

@Module({
  imports: [CustomViewCoreModule],
  exports: [CustomViewCoreModule],
})
export class CustomViewModule extends ConfigurableModuleClass {
  /**
   * Enables saved views for the supplied public list connections.
   * @param connections - Lists whose user or workspace scope can be resolved.
   * @returns A module registering the required entities and list contracts.
   */
  static forFeature(
    connections: readonly ConnectionClass<object>[],
  ): DynamicModule {
    const resources = connections.map(describeViewResource);
    const modules = [
      ...new Set(
        resources.map(({ scope }) =>
          scope === "user" ? UserCustomViewModule : WorkspaceCustomViewModule,
        ),
      ),
    ];
    @Module({})
    class CustomViewFeatureModule {}

    return {
      module: CustomViewFeatureModule,
      imports: [
        CustomViewModule,
        ...modules,
        GraphQLModule.forFeature({
          enums: resources.flatMap(({ key, scope }) => {
            const values = {
              [key]: { value: key, description: `Views of ${key} resources.` },
            };
            const scoped =
              scope === "user"
                ? userCustomViewResourceTypeEnum
                : workspaceCustomViewResourceTypeEnum;
            return [
              { ...customViewResourceTypeEnum, values },
              { ...scoped, values },
            ];
          }),
        }),
      ],
      exports: [CustomViewModule, ...modules],
      providers: [
        { provide: CUSTOM_VIEW_FEATURE_RESOURCES, useValue: resources },
      ],
    };
  }
}
