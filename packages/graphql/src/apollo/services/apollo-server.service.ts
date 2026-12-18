/* eslint-disable @typescript-eslint/require-await -- Apollo plugin hooks return promises even for synchronous work. */
import type { ApolloServerPlugin } from "@apollo/server";
import { ApolloServer } from "@apollo/server";
import { ApolloServerPluginLandingPageDisabled } from "@apollo/server/plugin/disabled";
import { ApolloServerPluginDrainHttpServer } from "@apollo/server/plugin/drainHttpServer";
import { expressMiddleware } from "@as-integrations/express5";
import type { OnModuleDestroy } from "@nestjs/common";
import { Injectable, Logger, RequestMethod } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import {
  ApplicationConfig,
  HttpAdapterHost,
  ModulesContainer,
} from "@nestjs/core";
import { ROUTE_MAPPED_MESSAGE } from "@nestjs/core/helpers/messages.js";
import type { Express, Response } from "express";
import { GraphQLError, GraphQLSchema } from "graphql";

import type { GraphQLModuleOptions } from "../../interfaces/graphql-module-options.interface.js";
import { ResolverDecoratorHost } from "../../resolver-decorator-host.js";
import { normalizeRoutePath } from "../../utils/normalize-route-path.util.js";
import { GraphiQLPlaygroundPlugin } from "../graphiql/graphiql-playground.plugin.js";
import type { GraphiQLOptions } from "../graphiql/interfaces/graphi-ql-options.interface.js";
import { SubscriptionRequest } from "../subscription-request.js";
import { subscriptionTransportPlugin } from "../subscription-transport.plugin.js";
import { createSubscriptionHandler } from "../utils/create-subscription-handler.util.js";
import { createSubscriptionPlugin } from "../utils/create-subscription-plugin.util.js";
import { PluginsExplorerService } from "./plugins-explorer.service.js";

@Injectable()
export class ApolloServerService implements OnModuleDestroy {
  private apolloServer: ApolloServer;
  private readonly streams = new Set<Response>();
  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly applicationConfig: ApplicationConfig,
    private readonly resolverDecoratorHost: ResolverDecoratorHost,
    private readonly modulesContainer: ModulesContainer,
  ) {}

  async start(
    config: GraphQLModuleOptions,
    schema: GraphQLSchema,
    transformError: (error: Error) => GraphQLError,
    transformRequestError: (error: unknown) => GraphQLError,
  ) {
    const httpAdapter = this.httpAdapterHost.httpAdapter;
    if (!httpAdapter) {
      return;
    }
    const options: GraphQLModuleOptions & { path: string } = {
      stopOnTerminationSignals: false,
      ...config,
      path: this.applyGlobalPrefix(config.path ?? "/graphql", config),
    };
    // The debug setting belongs to Nest Boot error mapping.
    delete options.debug;
    const useGraphiQL = options.graphiql;
    let landingPagePlugin: ApolloServerPlugin;
    if (useGraphiQL) {
      const graphiQlPlaygroundOpts: GraphiQLOptions =
        typeof useGraphiQL === "object" ? { ...useGraphiQL } : {};
      graphiQlPlaygroundOpts.url ??= options.path;
      landingPagePlugin = new GraphiQLPlaygroundPlugin(graphiQlPlaygroundOpts);
    } else {
      landingPagePlugin = ApolloServerPluginLandingPageDisabled();
    }

    this.wrapContextResolver(options, transformRequestError);
    options.plugins = [
      subscriptionTransportPlugin,
      ...(options.plugins ?? []),
      landingPagePlugin,
      this.createRequestLifecycleHooksPlugin(),
      ...new PluginsExplorerService(this.modulesContainer).explore(),
      createSubscriptionPlugin(transformError, options),
    ];
    await this.registerExpress(options, schema);
    Logger.log(
      ROUTE_MAPPED_MESSAGE(options.path, RequestMethod.POST),
      "GraphQLModule",
    );
  }

  async onModuleDestroy() {
    for (const stream of this.streams) {
      stream.end();
    }
    await this.apolloServer?.stop();
  }

  private applyGlobalPrefix(path: string, options: GraphQLModuleOptions) {
    const prefix =
      options.useGlobalPrefix && this.applicationConfig.getGlobalPrefix();
    return (
      (prefix ? normalizeRoutePath(prefix) : "") + normalizeRoutePath(path)
    );
  }

  private async registerExpress(
    options: GraphQLModuleOptions,
    schema: GraphQLSchema,
  ) {
    const path = options.path ?? "/graphql";
    const httpAdapter = this.httpAdapterHost.httpAdapter;

    const app: Express = httpAdapter.getInstance();
    const drainHttpServerPlugin = ApolloServerPluginDrainHttpServer({
      httpServer: httpAdapter.getHttpServer(),
    });

    const server = new ApolloServer({
      ...options,
      schema,
      plugins: [...(options.plugins ?? []), drainHttpServerPlugin],
    });

    await server.start();

    const handleSubscription = schema.getSubscriptionType()
      ? createSubscriptionHandler(server, options, this.streams)
      : undefined;
    const handleHttp = expressMiddleware(server, { context: options.context });

    // Only match the exact path covered by the application's route middleware.
    app.all(path, (req, res, next) => {
      const eventStream = "text/event-stream; charset=utf-8";
      // Match Apollo's JSON representations before a mutation can have side effects.
      const accepted = req.accepts(
        "application/json; charset=utf-8",
        "application/graphql-response+json; charset=utf-8",
        "application/json; callbackSpec=1.0; charset=utf-8",
        eventStream,
      );
      if (accepted === false && req.method === "POST") {
        res.sendStatus(406);
        return;
      }
      if (accepted === eventStream) {
        if (!handleSubscription || req.method !== "POST") {
          res.sendStatus(406);
          return;
        }
        // graphql-sse expects the exact media type after negotiation.
        req.headers.accept = "text/event-stream";
        return handleSubscription(req, res);
      }

      // Apollo's Express integration expects a body even for the GraphiQL page.
      req.body ??= {};
      return handleHttp(req, res, next);
    });

    this.apolloServer = server;
  }

  private createRequestLifecycleHooksPlugin(): ApolloServerPlugin {
    const host = this.resolverDecoratorHost;
    const pending = new WeakMap<
      object,
      (errors?: readonly GraphQLError[]) => Promise<void>
    >();
    const finish = (context: object, errors?: readonly GraphQLError[]) => {
      const end = pending.get(context);
      pending.delete(context);
      void end?.(errors);
    };

    return {
      async requestDidStart(requestContext) {
        if (!host.hasRequestHooks()) {
          return;
        }

        const { request, contextValue } = requestContext;
        const hookContext = {
          query: request.query,
          operationName: request.operationName,
          variables: request.variables,
          context: contextValue,
        };
        // Apollo starts plugins concurrently. Register before awaiting our hook
        // so a sibling's failure can still close a late successful start.
        const started = Promise.resolve(host.onRequestStart(hookContext));
        pending.set(requestContext, async (errors) => {
          let state: unknown;
          try {
            state = await started;
          } catch {
            // A failed start propagates to Apollo and has no state to close.
            return;
          }
          void host.onRequestEnd({
            ...hookContext,
            operationName:
              requestContext.operationName ?? hookContext.operationName,
            errors,
            state,
          });
        });
        await started;

        return {
          async willSendResponse({ response, errors }) {
            const { body } = response;
            const failures =
              errors ??
              (body.kind === "single"
                ? body.singleResult.errors?.map((error) =>
                    error instanceof GraphQLError
                      ? error
                      : new GraphQLError(error.message, error),
                  )
                : undefined);
            // Apollo finishes the handshake while the SSE operation is still active.
            const http = request.http;
            if (
              http instanceof SubscriptionRequest &&
              http.stream &&
              !failures
            ) {
              http.onEnd = (terminalErrors) => {
                finish(requestContext, terminalErrors);
              };
              return;
            }
            finish(requestContext, failures);
          },
        };
      },
      async unexpectedErrorProcessingRequest({ requestContext, error }) {
        finish(requestContext, [
          error instanceof GraphQLError
            ? error
            : new GraphQLError(error.message, { cause: error }),
        ]);
      },
    };
  }

  private wrapContextResolver(
    options: GraphQLModuleOptions,
    transformRequestError: (error: unknown) => GraphQLError,
  ) {
    const context = options.context;
    options.context = async (request: { req?: unknown; res?: unknown }) => {
      try {
        const value = isFunction(context) ? await context(request) : context;
        return this.assignReqProperty(value, request.req ?? request);
      } catch (error) {
        throw transformRequestError(error);
      }
    };
  }

  private assignReqProperty(
    ctx: Record<string, unknown> | undefined,
    req: unknown,
  ) {
    if (!ctx) {
      return { req };
    }
    if (typeof ctx !== "object") {
      return ctx;
    }
    // Give each request its own context even when the application reuses an object.
    return ctx.req && typeof ctx.req === "object"
      ? this.cloneContext(ctx)
      : this.cloneContext(ctx, { req });
  }

  private cloneContext(
    ctx: Record<string, unknown>,
    properties?: Record<string, unknown>,
  ) {
    // Keeps the prototype (and so the methods of class-based contexts), just
    // like the copy Apollo Server makes of the context for every operation.
    return Object.assign(
      Object.create(Object.getPrototypeOf(ctx)),
      ctx,
      properties,
    );
  }
}
