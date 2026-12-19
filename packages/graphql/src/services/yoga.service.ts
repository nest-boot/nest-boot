import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { normalizePath } from "@nestjs/common/utils/shared.utils.js";
import {
  ApplicationConfig,
  HttpAdapterHost,
  ModulesContainer,
} from "@nestjs/core";
import type { Express } from "express";
import type { GraphQLError, GraphQLSchema } from "graphql";
import { createYoga, useExecutionCancellation } from "graphql-yoga";

import type { GraphQLModuleOptions } from "../interfaces/graphql-module-options.interface.js";
import { ResolverDecoratorHost } from "../resolver-decorator-host.js";
import { createMaskError } from "../utils/create-mask-error.util.js";
import { operationPlugin } from "../utils/operation-plugin.util.js";
import { PluginsExplorerService } from "./plugins-explorer.service.js";

@Injectable()
export class YogaService implements OnModuleDestroy {
  private dispose?: () => void | Promise<void>;

  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly applicationConfig: ApplicationConfig,
    private readonly resolverDecoratorHost: ResolverDecoratorHost,
    private readonly modulesContainer: ModulesContainer,
  ) {}

  start(
    options: GraphQLModuleOptions,
    schema: GraphQLSchema,
    resolverErrors: WeakSet<GraphQLError>,
  ) {
    if (!this.httpAdapterHost.httpAdapter) {
      return;
    }
    const app: Express = this.httpAdapterHost.httpAdapter.getInstance();
    const prefix = options.useGlobalPrefix
      ? this.applicationConfig.getGlobalPrefix()
      : "";
    const path = normalizePath(`${prefix}/${options.path ?? "graphql"}`);
    const yoga = createYoga({
      schema,
      graphqlEndpoint: path,
      graphiql: options.graphiql,
      context: options.context,
      maskedErrors: {
        maskError: createMaskError(options.debug, resolverErrors),
      },
      plugins: [
        useExecutionCancellation(),
        operationPlugin(options, this.resolverDecoratorHost),
        ...(options.plugins ?? []),
        ...new PluginsExplorerService(this.modulesContainer).explore(),
      ],
    });
    this.dispose = () => yoga.dispose();

    app.all(path, yoga.requestListener);
  }

  async onModuleDestroy() {
    await this.dispose?.();
  }
}
