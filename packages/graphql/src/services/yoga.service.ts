import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import {
  ApplicationConfig,
  HttpAdapterHost,
  ModulesContainer,
} from "@nestjs/core";
import type { Express, Request, Response } from "express";
import type { GraphQLError, GraphQLSchema } from "graphql";
import { createYoga, useExecutionCancellation } from "graphql-yoga";

import type { GraphQLModuleOptions } from "../interfaces/graphql-module-options.interface.js";
import { ResolverDecoratorHost } from "../resolver-decorator-host.js";
import { createMaskError } from "../utils/create-mask-error.util.js";
import { normalizeRoutePath } from "../utils/normalize-route-path.util.js";
import { operationPlugin } from "../utils/operation-plugin.util.js";
import { renderGraphiQL } from "../utils/render-graphi-ql.util.js";
import { PluginsExplorerService } from "./plugins-explorer.service.js";

@Injectable()
export class YogaService implements OnModuleDestroy {
  private readonly streams = new Set<Response>();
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
    const prefix =
      options.useGlobalPrefix && this.applicationConfig.getGlobalPrefix();
    const path =
      (prefix ? normalizeRoutePath(prefix) : "") +
      normalizeRoutePath(options.path ?? "/graphql");
    const yoga = createYoga<{ req: Request; res: Response }>({
      schema,
      graphqlEndpoint: path,
      landingPage: false,
      cors: false,
      multipart: false,
      logging: false,
      graphiql: !!options.graphiql,
      // Yoga embeds GraphiQL 5. Keep the v6 editor and its SSE client.
      renderGraphiQL: () =>
        renderGraphiQL({
          url: path,
          ...(typeof options.graphiql === "object" ? options.graphiql : {}),
        }),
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

    // Negotiate before any mutation can run. Only mount the exact path covered by Nest middleware.
    app.all(path, (req, res) => {
      const eventStream = "text/event-stream; charset=utf-8";
      const accepted = req.accepts(
        "application/json; charset=utf-8",
        "application/graphql-response+json; charset=utf-8",
        eventStream,
      );
      if (req.method === "POST") {
        if (!accepted) {
          return void res.sendStatus(406);
        }
        if (!req.is("application/json")) {
          return void res.sendStatus(415);
        }
        req.headers.accept = accepted.split(";")[0];
      }
      if (accepted === eventStream) {
        if (!schema.getSubscriptionType() || req.method !== "POST") {
          return void res.sendStatus(406);
        }
        this.streams.add(res);
        res.once("close", () => this.streams.delete(res));
      }
      return yoga(req, res, { req, res });
    });
  }

  async onModuleDestroy() {
    for (const stream of this.streams) {
      stream.end();
    }
    await this.dispose?.();
  }
}
