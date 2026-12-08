import {
  type CanActivate,
  type ConfigurableModuleAsyncOptions,
  ConfigurableModuleBuilder,
  type DynamicModule,
  type ExecutionContext,
  Inject,
  Injectable,
  Module,
  Optional,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  Args,
  Field,
  GqlExecutionContext,
  ObjectType,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nestjs/graphql";

import { GraphQLForbiddenError, withDynamicResolver } from "../src/index.js";

export const TENANT_NAME = Symbol("TENANT_NAME");
export const OPTIONAL_SUFFIX = Symbol("OPTIONAL_SUFFIX");
const IS_PUBLIC_TEST_KEY = "test:isPublic";
export const PublicTest = () => SetMetadata(IS_PUBLIC_TEST_KEY, true);

export interface TenantResolverOptions {
  tenant: string;
  decorators?: ClassDecorator[];
}

export interface GqlRequestContext {
  req: { headers: Record<string, string | undefined> };
}

export interface GqlResponseBody {
  data?: Record<string, unknown>;
  errors?: { message?: string }[];
}

/**
 * Executes a GraphQL POST request against a listening Nest application URL.
 * @param baseUrl - Base URL returned by `app.getUrl()`.
 * @param query - GraphQL query string.
 * @param headers - Optional extra request headers.
 * @returns Parsed GraphQL JSON response body.
 */
export async function postGraphQL(
  baseUrl: string,
  query: string,
  headers: Record<string, string> = {},
): Promise<GqlResponseBody> {
  const response = await fetch(`${baseUrl}/graphql`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify({ query }),
  });
  expect(response.status).toBe(200);
  return (await response.json()) as GqlResponseBody;
}

@ObjectType()
export class TenantNode {
  @Field(() => String)
  tenant!: string;
}

@ObjectType()
export class AlternateTenantNode {
  @Field(() => String)
  tenant!: string;
}

@Injectable()
export class PublicTestGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (
      this.reflector.getAllAndOverride<boolean | undefined>(
        IS_PUBLIC_TEST_KEY,
        [context.getHandler(), context.getClass()],
      )
    ) {
      return true;
    }
    throw new GraphQLForbiddenError("PublicTest required");
  }
}

@Injectable()
export class TenantHeaderGuard implements CanActivate {
  constructor(@Inject(TENANT_NAME) private readonly tenant: string) {}

  canActivate(context: ExecutionContext): boolean {
    const gqlCtx =
      GqlExecutionContext.create(context).getContext<GqlRequestContext>();
    if (gqlCtx.req.headers["x-tenant"] === this.tenant) {
      return true;
    }
    throw new GraphQLForbiddenError("Invalid tenant header");
  }
}

@Resolver(() => TenantNode)
export class TenantResolver {
  constructor(
    @Inject(TENANT_NAME) private readonly tenant: string,
    @Optional() @Inject(OPTIONAL_SUFFIX) private readonly suffix = "default",
  ) {}

  @Query(() => TenantNode)
  tenantInfo(): TenantNode {
    return { tenant: `${this.tenant}:${this.suffix}` };
  }

  @ResolveField(() => String)
  badge(@Parent() node: TenantNode): string {
    return `[${node.tenant}]`;
  }
}

export class BaseWithInjectedSecret {
  constructor(@Inject(TENANT_NAME) protected readonly secretTenant: string) {}
}

@Injectable()
@Resolver()
export class InheritedInjectDerivedResolver extends BaseWithInjectedSecret {
  @Query(() => String)
  inheritedTenantEcho(): string {
    return this.secretTenant;
  }
}

@Resolver("TenantNode")
export class StringNamedTenantResolver {
  @ResolveField(() => String)
  stringNamedTag(@Parent() node: TenantNode): string {
    return `tag:${node.tenant}`;
  }
}

export class UndecoratedPingResolver {
  @Query(() => String)
  barePing(@Args("echo", { defaultValue: "pong" }) echo: string): string {
    return echo;
  }
}

const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<TenantResolverOptions>().build();

@Module({
  providers: [
    {
      provide: TENANT_NAME,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: TenantResolverOptions) => options.tenant,
    },
  ],
})
export class TenantGraphQLModule extends ConfigurableModuleClass {
  static override register(options: TenantResolverOptions): DynamicModule {
    const base = super.register(options);
    return withDynamicResolver(
      {
        ...base,
        providers: [...(base.providers ?? []), TenantResolver],
      },
      TenantResolver,
      {
        inject: [MODULE_OPTIONS_TOKEN],
        useFactory: (resolved: TenantResolverOptions) => ({
          decorators: resolved.decorators,
        }),
      },
    );
  }

  static override registerAsync(
    options: ConfigurableModuleAsyncOptions<TenantResolverOptions>,
  ): DynamicModule {
    return withDynamicResolver(super.registerAsync(options), TenantResolver, {
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: async (resolved: TenantResolverOptions) => {
        await new Promise<void>((resolve) => setImmediate(resolve));
        return { decorators: resolved.decorators };
      },
    });
  }
}
