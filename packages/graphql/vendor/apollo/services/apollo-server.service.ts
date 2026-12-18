import {
  ApolloServer,
  type ApolloServerPlugin,
  type BaseContext,
} from "@apollo/server";
import { ApolloServerPluginLandingPageDisabled } from "@apollo/server/plugin/disabled";
import { ApolloServerPluginDrainHttpServer } from "@apollo/server/plugin/drainHttpServer";
import {
  Injectable,
  type OnModuleDestroy,
  Logger,
  RequestMethod,
} from "@nestjs/common";
import { expressMiddleware } from "@as-integrations/express5";
import {
  HttpAdapterHost,
  ApplicationConfig,
  ModulesContainer,
} from "@nestjs/core";
import { ROUTE_MAPPED_MESSAGE } from "@nestjs/core/helpers/messages.js";
import { normalizeRoutePath } from "../../graphql/utils/normalize-route-path.util.js";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import {
  type GraphQLModuleOptions,
  ResolverDecoratorHost,
} from "../../graphql/index.js";
import { GraphQLError, GraphQLSchema } from "graphql";
import type { Express, Response } from "express";
import { GraphiQLPlaygroundPlugin } from "../graphiql/graphiql-playground.plugin.js";
import { GraphiQLOptions } from "../graphiql/interfaces/graphiql-options.interface.js";
import {
  createSubscriptionHandler,
  createSubscriptionPlugin,
  SubscriptionRequest,
  subscriptionTransportPlugin,
} from "./subscription.js";
import { PluginsExplorerService } from "./plugins-explorer.service.js";

@Injectable()
export class ApolloServerService implements OnModuleDestroy {
  private apolloServer: ApolloServer<BaseContext>;
  private readonly streams = new Set<Response>();
  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly applicationConfig: ApplicationConfig,
    private readonly resolverDecoratorHost: ResolverDecoratorHost,
    private readonly modules: ModulesContainer,
  ) {}

  async start(
    config: GraphQLModuleOptions,
    schema: GraphQLSchema,
    transformError: (error: Error) => GraphQLError,
    transformRequestError: (error: unknown) => GraphQLError,
  ) {
    const httpAdapter = this.httpAdapterHost.httpAdapter;
    if (!httpAdapter) return;
    const options: GraphQLModuleOptions = {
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
    const plugins = [
      subscriptionTransportPlugin,
      ...(options.plugins ?? []),
      landingPagePlugin,
    ];
    if (options.preserveHttpStatusForExecutionErrors !== false)
      plugins.push(this.createPreserveHttpStatusPlugin());
    plugins.push(
      this.createRequestLifecycleHooksPlugin(),
      ...new PluginsExplorerService(this.modules).explore(),
      createSubscriptionPlugin(transformError),
    );
    options.plugins = plugins;
    await this.registerExpress(options, schema);
    Logger.log(
      ROUTE_MAPPED_MESSAGE(options.path, RequestMethod.POST),
      "GraphQLModule",
    );
  }

  async onModuleDestroy() {
    for (const stream of this.streams) stream.end();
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
    const { path } = options;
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

  private createRequestLifecycleHooksPlugin() {
    // Exposes the "request start"/"request end" hooks registered through the
    // `ResolverDecoratorHost` so that consumers can instrument (and measure)
    // the entire lifecycle of a single GraphQL operation.
    const resolverDecoratorHost = () => this.resolverDecoratorHost;
    // The "request end" hook of each operation whose "request start" hook
    // completed, until it is called. Removed before the call, so that it is
    // called once whichever of the events below comes first.
    const pendingEndHooks = new WeakMap<
      object,
      (endRequestContext: any, errors?: readonly GraphQLError[]) => void
    >();
    const endRequest = (
      requestContext: object,
      endRequestContext: any,
      errors?: readonly GraphQLError[],
    ) => {
      const endHook = pendingEndHooks.get(requestContext);
      pendingEndHooks.delete(requestContext);
      endHook?.(endRequestContext, errors);
    };

    return {
      async requestDidStart(requestContext: any) {
        const host = resolverDecoratorHost();
        if (!host?.hasRequestHooks()) {
          return;
        }

        const hookContext = {
          query: requestContext.request?.query,
          operationName: requestContext.request?.operationName,
          variables: requestContext.request?.variables,
          context: requestContext.contextValue,
        };
        // A failing start hook fails the operation instead of being ignored
        const state = await host.onRequestStart(hookContext);

        pendingEndHooks.set(requestContext, (endRequestContext, errors) =>
          host.onRequestEnd({
            ...hookContext,
            operationName:
              endRequestContext.operationName ?? hookContext.operationName,
            errors,
            state,
          }),
        );

        return {
          async willSendResponse(endRequestContext: any) {
            const body = endRequestContext.response?.body;
            const errors =
              endRequestContext.errors ??
              (body?.kind === "single" ? body.singleResult?.errors : undefined);

            // Apollo finishes the handshake while the SSE operation is still active.
            const http = requestContext.request.http;
            if (http instanceof SubscriptionRequest && http.stream && !errors) {
              http.onEnd = (terminalErrors) =>
                endRequest(requestContext, endRequestContext, terminalErrors);
              return;
            }
            endRequest(requestContext, endRequestContext, errors);
          },
        };
      },
      // Apollo Server does not call "willSendResponse" when processing an
      // operation fails with an error it does not expect (thrown by the
      // persisted queries cache or by a plugin, for instance): it reports the
      // error here, and the operation ends here as well.
      async unexpectedErrorProcessingRequest({ requestContext, error }: any) {
        const errors = [
          error instanceof GraphQLError
            ? error
            : new GraphQLError(error?.message ?? String(error), {
                originalError: error instanceof Error ? error : undefined,
              }),
        ];
        try {
          endRequest(requestContext, requestContext, errors);
        } catch (err) {
          // Apollo Server answers "Internal server error" already: rethrown,
          // the error of the hook would be sent to the client in its place
          requestContext.logger?.error(`The "request end" hook failed: ${err}`);
        }
      },
    };
  }

  private createPreserveHttpStatusPlugin() {
    // When a resolver throws an error whose `extensions.http.status` is set
    // (either directly via GraphQLError or transitively via NestJS HTTP
    // exceptions in user code), Apollo Server uses that value as the HTTP
    // response status. Some GraphQL clients/UIs then refuse to parse the
    // response as a normal `{ data, errors }` payload and instead wrap it as
    // a transport-level error. Reset the HTTP status to 200 once execution
    // has run so the response shape stays stable. Request-level failures
    // (parse, validate) are unaffected because their body has no `data` key.
    // @see https://github.com/nestjs/graphql/issues/2940
    return {
      async requestDidStart() {
        return {
          async willSendResponse(requestContext: any) {
            const body = requestContext.response?.body;
            if (
              body?.kind === "single" &&
              "data" in (body.singleResult ?? {}) &&
              requestContext.response?.http
            ) {
              requestContext.response.http.status = 200;
            }
          },
        };
      },
    };
  }

  private wrapContextResolver(
    options: GraphQLModuleOptions,
    transformRequestError: (error: unknown) => GraphQLError,
  ) {
    const context = options.context;
    options.context = async (request) => {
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
