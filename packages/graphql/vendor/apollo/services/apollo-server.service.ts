import {
  ApolloServer,
  type ApolloServerPlugin,
  type BaseContext,
} from "@apollo/server";
import {
  ApolloServerErrorCode,
  unwrapResolverError,
} from "@apollo/server/errors";
import { ApolloServerPluginLandingPageDisabled } from "@apollo/server/plugin/disabled";
import { ApolloServerPluginDrainHttpServer } from "@apollo/server/plugin/drainHttpServer";
import {
  HttpException,
  HttpStatus,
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
import { GraphQLError, GraphQLFormattedError, GraphQLSchema } from "graphql";
import type { Express, Response } from "express";
import { STATUS_CODES } from "node:http";
import { GraphiQLPlaygroundPlugin } from "../graphiql/graphiql-playground.plugin.js";
import { GraphiQLOptions } from "../graphiql/interfaces/graphiql-options.interface.js";
import {
  createSubscriptionHandler,
  createSubscriptionPlugin,
} from "./subscription.js";
import { PluginsExplorerService } from "./plugins-explorer.service.js";

const apolloPredefinedExceptions: Partial<Record<HttpStatus, string>> = {
  [HttpStatus.BAD_REQUEST]: ApolloServerErrorCode.BAD_REQUEST,
  [HttpStatus.UNPROCESSABLE_ENTITY]: ApolloServerErrorCode.BAD_USER_INPUT,
  [HttpStatus.UNAUTHORIZED]: "UNAUTHENTICATED",
  [HttpStatus.FORBIDDEN]: "FORBIDDEN",
};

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
  ) {
    const httpAdapter = this.httpAdapterHost.httpAdapter;
    if (!httpAdapter) return;
    const options: GraphQLModuleOptions = {
      stopOnTerminationSignals: false,
      ...config,
      path: this.applyGlobalPrefix(config.path ?? "/graphql", config),
    };
    // Only GraphQLExceptionFilter consumes the Nest Boot debug setting.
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

    this.wrapContextResolver(options);
    this.wrapFormatErrorFn(options);
    const plugins = [
      // Check the transport before operation hooks can reserve a budget.
      createSubscriptionPlugin(transformError),
      ...(options.plugins ?? []),
      landingPagePlugin,
    ];
    if (options.preserveHttpStatusForExecutionErrors !== false)
      plugins.push(this.createPreserveHttpStatusPlugin());
    plugins.push(
      this.createRequestLifecycleHooksPlugin(),
      ...new PluginsExplorerService(this.modules).explore(),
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
      const accepted = req.headers.accept
        ?.toLowerCase()
        .includes("text/event-stream")
        ? req.accepts(
            "application/json",
            "application/graphql-response+json",
            eventStream,
          )
        : undefined;
      if (accepted === false) {
        res.sendStatus(406);
        return;
      }
      if (accepted === eventStream) {
        // Apollo checks Accept after execution, which is too late for mutations.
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

  private wrapFormatErrorFn(options: GraphQLModuleOptions) {
    if (options.autoTransformHttpErrors === false) {
      return;
    }
    if (options.formatError) {
      const origFormatError = options.formatError;
      const transformHttpErrorFn = this.createTransformHttpErrorFn();
      options.formatError = (
        formattedError: GraphQLFormattedError,
        err: any,
      ) => {
        formattedError = transformHttpErrorFn(
          formattedError,
          err,
        ) as GraphQLError;
        return origFormatError(formattedError, err);
      };
    } else {
      options.formatError = this.createTransformHttpErrorFn();
    }
  }

  private createTransformHttpErrorFn() {
    return (
      formattedError: GraphQLFormattedError,
      originalError: any,
    ): GraphQLFormattedError => {
      const exceptionRef = unwrapResolverError(originalError);
      // Check the class, not the shape: errors thrown by HTTP clients (e.g.
      // superagent) also have "status" and "response.statusCode", but their
      // "response" holds the outbound request (headers included) and must
      // never be sent to the client.
      if (!(exceptionRef instanceof HttpException)) {
        return formattedError;
      }

      let error: GraphQLError;

      const httpStatus = exceptionRef.getStatus();
      let message = exceptionRef.message;
      let response = exceptionRef.getResponse();
      // An Error given as the response (e.g. "new BadGatewayException(err)")
      // is not meant for the client: its properties may hold, for instance,
      // the outbound request of an HTTP client error. As the HTTP adapters
      // do, send the standard message and body of the status instead.
      if (response instanceof Error) {
        message = STATUS_CODES[httpStatus] ?? "Error";
        response = { statusCode: httpStatus, message };
      }
      if (httpStatus in apolloPredefinedExceptions) {
        error = new GraphQLError(message, {
          path: formattedError.path,
          extensions: {
            ...formattedError.extensions,
            code: apolloPredefinedExceptions[httpStatus],
          },
        });
      } else {
        error = new GraphQLError(message, {
          path: formattedError.path,
          extensions: {
            ...formattedError.extensions,
            code: ApolloServerErrorCode.INTERNAL_SERVER_ERROR,
            status: httpStatus,
          },
        });
      }
      if (response) {
        error.extensions["originalError"] = response;
      }
      (error as any).locations = formattedError.locations;
      return error;
    };
  }

  private wrapContextResolver(
    targetOptions: GraphQLModuleOptions,
    originalOptions: GraphQLModuleOptions = { ...targetOptions },
  ) {
    if (!targetOptions.context) {
      targetOptions.context = async (contextOrRequest) => {
        return {
          req: contextOrRequest.req ?? contextOrRequest,
        };
      };
    } else if (isFunction(targetOptions.context)) {
      targetOptions.context = async (...args: unknown[]) => {
        const ctx = await (originalOptions.context as Function)(...args);
        const contextOrRequest = args[0] as Record<string, unknown>;
        return this.assignReqProperty(
          ctx,
          contextOrRequest.req ?? contextOrRequest,
        );
      };
    } else {
      targetOptions.context = async (contextOrRequest) => {
        // The object is shared by all requests, so each one gets its own copy
        // (made by "assignReqProperty")
        return this.assignReqProperty(
          originalOptions.context,
          contextOrRequest.req ?? contextOrRequest,
        );
      };
    }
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
