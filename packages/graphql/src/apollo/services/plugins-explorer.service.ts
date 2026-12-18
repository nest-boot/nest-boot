import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import { InstanceWrapper } from "@nestjs/core/injector/instance-wrapper.js";
import { ModulesContainer } from "@nestjs/core/injector/modules-container.js";

import { BaseExplorerService } from "../../services/base-explorer.service.js";
import { PLUGIN_METADATA } from "../constants/apollo.constants.js";

export class PluginsExplorerService extends BaseExplorerService {
  constructor(private readonly modulesContainer: ModulesContainer) {
    super();
  }

  explore() {
    const plugins = this.flatMap(this.modulesContainer.values(), (instance) =>
      this.filterPlugins(instance),
    );
    const last = (plugin: object) =>
      Number(
        Reflect.getMetadata(PLUGIN_METADATA, plugin.constructor) === "last",
      );
    return plugins.sort((a, b) => last(a) - last(b));
  }

  filterPlugins<T = any>(wrapper: InstanceWrapper<T>) {
    if (wrapper.isAlias) {
      return undefined;
    }
    const { instance, token } = wrapper;
    const pluginClass = instance ? instance.constructor : token;
    if (
      !isFunction(pluginClass) ||
      !Reflect.getMetadata(PLUGIN_METADATA, pluginClass)
    ) {
      return undefined;
    }
    // Plugins are handed to Apollo Server once: the instance of a plugin that
    // is not static is a placeholder whose constructor never ran
    if (!wrapper.isDependencyTreeStatic() || wrapper.isTransient) {
      throw new Error(
        `"${pluginClass.name}" plugin is request or transient-scoped, or depends on a request-scoped provider. Classes annotated with the "@Plugin()" decorator must be static (singleton).`,
      );
    }
    return instance;
  }
}
