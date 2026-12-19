import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { normalizePath } from "@nestjs/common/utils/shared.utils.js";
import {
  ApplicationConfig,
  DiscoveryService,
  HttpAdapterHost,
} from "@nestjs/core";
import type { Express } from "express";
import type { GraphQLError, GraphQLSchema } from "graphql";
import { createYoga, useExecutionCancellation } from "graphql-yoga";

import { PLUGIN_METADATA } from "../graphql.constants.js";
import type { GraphQLModuleOptions } from "../interfaces/graphql-module-options.interface.js";
import type { GraphQLPlugin } from "../types/graphql-plugin.type.js";
import { argumentPreparationPlugin } from "../utils/argument-preparation-plugin.util.js";
import { createMaskError } from "../utils/create-mask-error.util.js";
import { operationPlugin } from "../utils/operation-plugin.util.js";

@Injectable()
export class YogaService implements OnModuleDestroy {
  private dispose?: () => void | Promise<void>;

  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly applicationConfig: ApplicationConfig,
    private readonly discoveryService: DiscoveryService,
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
        operationPlugin(options),
        ...(options.plugins ?? []),
        ...this.discoverPlugins(),
        argumentPreparationPlugin(schema),
      ],
    });
    this.dispose = () => yoga.dispose();

    app.all(path, yoga.requestListener);
  }

  private discoverPlugins(): GraphQLPlugin[] {
    const plugins: GraphQLPlugin[] = [];
    const last: GraphQLPlugin[] = [];
    for (const provider of this.discoveryService.getProviders()) {
      if (provider.isAlias) {
        continue;
      }
      const target: unknown = provider.instance?.constructor ?? provider.token;
      if (typeof target !== "function") {
        continue;
      }
      const order: unknown = Reflect.getMetadata(PLUGIN_METADATA, target);
      if (!order) {
        continue;
      }
      if (provider.isTransient || !provider.isDependencyTreeStatic()) {
        throw new Error(
          `GraphQL plugin ${target.name} must be a singleton provider`,
        );
      }
      (order === "last" ? last : plugins).push(provider.instance);
    }
    return plugins.concat(last);
  }

  async onModuleDestroy() {
    await this.dispose?.();
  }
}
